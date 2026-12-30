import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {temporaryPostgres} from "./helpers/temporary-postgres.mjs";
import {trackedPool,closeTrackedPool} from "./helpers/tracked-pool.mjs";
import {migrate} from "../dist/packages/persistence/src/database.js";
import {tokenDigest} from "../dist/packages/auth/src/identity.js";
import {Scheduler} from "../dist/packages/scheduling/src/scheduler.js";
import {MediaCoordinator} from "../dist/packages/media/src/coordinator.js";
import {MeshProvider,MeshPilot,meshExchangeDto} from "../dist/packages/media/src/mesh.js";
const org="mesh_test";
const peer=()=>randomBytes(16).toString("hex");
test("mesh pilot enforces two rooms, four seats, authorization, isolated signaling and room closure",async()=>{
  const db=await temporaryPostgres(),pool=trackedPool({...db.options,max:8});
  try{
    await migrate(pool);await pool.query("INSERT INTO organizations(id,email_login_enabled) VALUES($1,false)",[org]);
    const sessions=new Map();
    for(const [id,role] of [["host_a","host"],["host_b","host"],["host_c","host"],["guest_a","employee"],["guest_b","employee"],["guest_c","employee"],["guest_d","employee"],["outsider","employee"]]){
      await pool.query("INSERT INTO employees(organization_id,employee_id,email,role) VALUES($1,$2,$3,$4)",[org,id,id+"@example.test",role]);
      const token=randomBytes(32).toString("hex");sessions.set(id,token);
      await pool.query("INSERT INTO sessions(token_digest,organization_id,employee_id,assurance,expires_at) VALUES($1,$2,$3,'mfa',clock_timestamp()+interval '1 hour')",[tokenDigest(token),org,id]);
    }
    const provider=new MeshProvider("wss://preview.example.test"),scheduler=new Scheduler(pool,4),media=new MediaCoordinator(pool,provider),pilot=new MeshPilot(pool,provider);
    const payload={title:"Pilot",localStart:new Date(Date.now()+120000).toISOString().slice(0,16),timezone:"UTC",durationMinutes:30,recurrence:{frequency:"once",interval:1,count:1}};
    const t=id=>sessions.get(id);
    const a=(await scheduler.create(t("host_a"),payload)).occurrences[0].id,b=(await scheduler.create(t("host_b"),payload)).occurrences[0].id;
    await assert.rejects(()=>scheduler.create(t("host_c"),payload),e=>e.code==="SCHEDULE_CAPACITY_REACHED");
    await media.start(t("host_a"),a);await media.start(t("host_b"),b);
    const pa=peer(),pb=peer(),pg=peer(),pc=peer();
    const body=(id,ack=0,outgoing=[])=>({peerId:id,ack,media:{mic:false,video:"off"},outgoing});
    const x=(s,id,v)=>pilot.exchange(t(s),id,meshExchangeDto.parse(v));
    assert.equal((await x("host_a",a,body(pa))).peers.length,0);
    assert.equal((await x("host_b",b,body(pb))).peers.length,0);
    await assert.rejects(()=>x("outsider",a,body(peer())),e=>e.code==="FORBIDDEN");
    for(const guest of ["guest_a","guest_b","guest_c","guest_d"]){
      await scheduler.invite(t("host_a"),a,guest);await scheduler.requestJoin(t(guest),a);
    }
    await assert.rejects(()=>x("guest_a",a,body(pg)),e=>e.code==="FORBIDDEN");
    for(const guest of ["guest_a","guest_b","guest_c"])await scheduler.decideJoin(t("host_a"),a,guest,"admit");
    await assert.rejects(()=>scheduler.decideJoin(t("host_a"),a,"guest_d","admit"),e=>e.code==="PARTICIPANT_CAPACITY_REACHED");
    assert.equal((await x("guest_a",a,body(pg))).peers[0].id,pa);
    await x("guest_b",a,body(peer()));await x("guest_c",a,body(peer()));
    assert.equal((await x("host_a",a,body(pa))).peers.length,3);
    await assert.rejects(()=>x("guest_a",a,body(pa)),e=>e.code==="FORBIDDEN");
    await assert.rejects(()=>x("guest_a",a,body(pc)),e=>e.code==="ROOM_ID_CONFLICT");
    const msg={target:pg,payload:{type:"offer",sdp:"v=0\r\n"}};
    await x("host_a",a,body(pa,0,[msg]));
    const received=await x("guest_a",a,body(pg));assert.equal(received.signals.length,1);assert.equal(received.signals[0].from,pa);
    assert.equal((await x("guest_a",a,body(pg,received.signals[0].seq))).signals.length,0);
    assert.equal((await x("host_b",b,body(pb))).signals.length,0);
    await media.end(t("host_a"),a);
    await assert.rejects(()=>x("guest_a",a,body(pg)),e=>e.code==="FORBIDDEN");
    assert.equal((await x("host_b",b,body(pb))).peers.length,0);
    await media.end(t("host_b"),b);
    assert.equal((await scheduler.create(t("host_a"),payload)).occurrences.length,1,"ended preview room releases its schedule");
  }finally{await closeTrackedPool(pool);await db.stop();}
});
