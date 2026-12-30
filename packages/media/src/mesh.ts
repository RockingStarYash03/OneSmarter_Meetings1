import type {Pool} from "pg";
import {z} from "zod";
import {authorizeMutation,tokenDigest} from "../../auth/src/identity.ts";
import {reject,transaction,validateId} from "../../persistence/src/database.ts";
import {participantIdentity,roomName} from "./provider.ts";
import type {MediaProvider} from "./provider.ts";

export const MESH_CAPACITY=4;
const LEASE_MS=18000;
const peerId=z.string().regex(/^[a-f0-9]{32}$/);
const media=z.strictObject({mic:z.boolean(),video:z.enum(["off","camera","screen"])});
const payload=z.discriminatedUnion("type",[
  z.strictObject({type:z.literal("offer"),sdp:z.string().startsWith("v=0").max(12000)}),
  z.strictObject({type:z.literal("answer"),sdp:z.string().startsWith("v=0").max(12000)}),
  z.strictObject({type:z.literal("ice"),candidate:z.strictObject({candidate:z.string().max(2048),sdpMid:z.string().max(32).nullable().optional(),sdpMLineIndex:z.number().int().min(0).max(15).nullable().optional(),usernameFragment:z.string().max(256).nullable().optional()})}),
]);
export const meshExchangeDto=z.strictObject({peerId,ack:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),media,outgoing:z.array(z.strictObject({target:peerId,payload})).max(1)});
export const meshLeaveDto=z.strictObject({peerId});
type Exchange=z.infer<typeof meshExchangeDto>;
type Payload=z.infer<typeof payload>;
type Media=z.infer<typeof media>;
type Signal={seq:number;from:string;payload:Payload};
type Peer={id:string;identity:string;employeeId:string;role:"host"|"employee";session:string;until:number;media:Media;inbox:Signal[];next:number};
type Room={name:string;peers:Map<string,Peer>};

/** A single-instance signaling provider. Media is exchanged ONLY browser-to-browser.
 * No SFU claims, relay, recording, or permanent media storage. */
export class MeshProvider implements MediaProvider {
  readonly maxParticipants=MESH_CAPACITY;
  readonly transport="mesh" as const;
  private rooms=new Map<string,Room>();
  readonly publicUrl:string;
  constructor(publicUrl:string){this.publicUrl=publicUrl;}
  async find(name:string){return this.rooms.has(name)?{name,maxParticipants:MESH_CAPACITY}:null;}
  async create(name:string){
    if(!this.rooms.has(name)){
      if(this.rooms.size>=2)reject("ROOM_CAPACITY_REACHED");
      this.rooms.set(name,{name,peers:new Map()});
    }
    return {name,maxParticipants:MESH_CAPACITY};
  }
  async remove(name:string){this.rooms.delete(name);}
  private room(name:string){
    const room=this.rooms.get(name)??reject("MEDIA_ROOM_UNAVAILABLE");
    const now=Date.now();
    for(const p of room.peers.values())if(p.until<=now)this.removePeer(room,p.id);
    return room;
  }
  private removePeer(room:Room,id:string){
    room.peers.delete(id);
    for(const p of room.peers.values())p.inbox=p.inbox.filter(m=>m.from!==id);
  }
  async participants(name:string){return [...this.room(name).peers.values()].map(p=>p.identity);}
  async disconnect(name:string,identity:string){
    const room=this.rooms.get(name);if(room)for(const p of room.peers.values())if(p.identity===identity)this.removePeer(room,p.id);
  }
  async token(_name:string,_identity:string,_displayName:string,_ttl:number):Promise<string>{
    return reject("MEDIA_NOT_CONFIGURED"); // no reusable or fake SFU credentials
  }
  exchange(name:string, identity:string, employeeId:string, role:"host"|"employee", session:string, input:Exchange){
    const room=this.room(name);
    let p=room.peers.get(input.peerId);
    if(p&&(p.session!==session||p.identity!==identity))reject("FORBIDDEN");
    if(!p){
      if(input.ack!==0||input.outgoing.length)reject("INVALID_ROOM_STATE");
      if([...room.peers.values()].some(x=>x.identity===identity))reject("ROOM_ID_CONFLICT");
      if(room.peers.size>=MESH_CAPACITY)reject("PARTICIPANT_CAPACITY_REACHED");
      p={id:input.peerId,identity,employeeId,role,session,until:Date.now()+LEASE_MS,media:input.media,inbox:[],next:1};
      room.peers.set(p.id,p);
    }
    if(input.ack>=p.next)reject("INVALID_REQUEST");
    p.until=Date.now()+LEASE_MS;
    p.media=input.media;
    p.inbox=p.inbox.filter(m=>m.seq>input.ack);
    for(const msg of input.outgoing){
      if(msg.target===p.id)reject("INVALID_REQUEST");
      const target=room.peers.get(msg.target);
      if(!target)continue; // peer may have left since the previous poll
      if(target.inbox.length>=64)reject("COLLABORATION_RATE_LIMITED");
      target.inbox.push({seq:target.next++,from:p.id,payload:msg.payload});
    }
    return {peers:[...room.peers.values()].filter(x=>x.id!==p.id).map(x=>({id:x.id,employeeId:x.employeeId,role:x.role,media:x.media})),signals:p.inbox.slice(0,16)};
  }
  leave(name:string,identity:string,session:string,id:string){
    const room=this.rooms.get(name),p=room?.peers.get(id);
    if(room&&p&&p.session===session&&p.identity===identity)this.removePeer(room,id);
  }
}

/** Every signaling exchange revalidates the session, active meeting and admitted DB seat.
 * Caller-controlled identities are never used as employee identities or room names. */
export class MeshPilot {
  private readonly pool:Pool;private readonly provider:MeshProvider;
  constructor(pool:Pool,provider:MeshProvider){this.pool=pool;this.provider=provider;}
  private async access(session:string,occurrenceId:string,fn:(access:{name:string;identity:string;employeeId:string;role:"host"|"employee";digest:string})=>unknown){
    validateId(occurrenceId);
    return transaction(this.pool,async tx=>{
      const a=await authorizeMutation(tx,session);
      const result=await tx.query<{room_id:string;role:"host"|"employee"}>(`SELECT r.room_id,p.role FROM meeting_occurrences o
        JOIN rooms r ON r.organization_id=o.organization_id AND r.room_id=o.live_room_id
        JOIN participants p ON p.organization_id=r.organization_id AND p.room_id=r.room_id
        WHERE o.organization_id=$1 AND o.occurrence_id=$2 AND p.employee_id=$3
        AND r.status='active' AND o.status='scheduled' AND o.starts_at<=clock_timestamp()+interval '15 minutes'
        AND o.ends_at>clock_timestamp()`,[a.organizationId,occurrenceId,a.employeeId]);
      const row=result.rows[0];if(!row)reject("FORBIDDEN");
      if(row.role==="host"&&a.role!=="host")reject("FORBIDDEN");
      const digest=tokenDigest(session),name=roomName(a.organizationId,row.room_id),identity=participantIdentity(a.organizationId,a.employeeId);
      await tx.query(`INSERT INTO media_access(organization_id,room_id,employee_id,session_digest) VALUES($1,$2,$3,$4)
        ON CONFLICT(organization_id,room_id,employee_id) DO UPDATE SET session_digest=EXCLUDED.session_digest,issued_at=clock_timestamp()`,[a.organizationId,row.room_id,a.employeeId,digest]);
      return fn({name,identity,employeeId:a.employeeId,role:row.role,digest});
    });
  }
  exchange(session:string,id:string,input:Exchange){
    return this.access(session,id,a=>this.provider.exchange(a.name,a.identity,a.employeeId,a.role,a.digest,input));
  }
  leave(session:string,id:string,peer:string){
    return this.access(session,id,a=>{this.provider.leave(a.name,a.identity,a.digest,peer);return {ok:true};});
  }
}
