import { api, errorMessage } from "../../api";
import type { MeshExchange, MeshPeerInfo, MeshPayload, MeshMedia } from "../../api";

export type MeshPeer = MeshPeerInfo & { connection: RTCPeerConnectionState; audio?: MediaStream; video?: MediaStream };
export type MeshView = { ready:boolean; peers:MeshPeer[]; media:MeshMedia; localVideo:MediaStream|null; localAudio:MediaStream|null; error:string; busy:boolean };
export const initialMeshView:MeshView={ready:false,peers:[],media:{mic:false,video:"off"},localVideo:null,localAudio:null,error:"",busy:false};
type Link={info:MeshPeerInfo;pc:RTCPeerConnection;audioSender?:RTCRtpSender;videoSender?:RTCRtpSender;audio?:MediaStream;video?:MediaStream;ice:RTCIceCandidateInit[]};
const uuid=()=>crypto.randomUUID().replaceAll("-","");
const rtcConfig:RTCConfiguration={iceServers:[{urls:"stun:stun.l.google.com:19302"}],bundlePolicy:"max-bundle"};

/** Small-room direct media engine. The API transports only offers, answers and candidates. */
export class MeshClient {
  private id=uuid(); private links=new Map<string,Link>(); private ack=0;
  private outgoing:MeshExchange["outgoing"]=[]; private disposed=false;
  private controller=new AbortController(); private timer:ReturnType<typeof setTimeout>|undefined;
  private view:MeshView={...initialMeshView};
  private audio:MediaStreamTrack|null=null;private audioStream:MediaStream|null=null;private video:MediaStreamTrack|null=null;
  private videoMode:MeshMedia["video"]="off";private busy=false;private captureGeneration=0;
  private serial=Promise.resolve();
  constructor(private meeting:string,private notify:(view:MeshView)=>void,private membershipChanged:()=>void=()=>{}){}
  private update(partial:Partial<MeshView>={}){
    if(this.disposed)return;
    this.view={...this.view,...partial,localAudio:this.audioStream,media:{mic:!!this.audio,video:this.videoMode},peers:[...this.links.values()].map(p=>({...p.info,connection:p.pc.connectionState,...(p.audio?{audio:p.audio}:{}),...(p.video?{video:p.video}:{})})),busy:this.busy};
    this.notify(this.view);
  }
  private active(link:Link){return !this.disposed&&this.links.get(link.info.id)===link;}
  private enqueue(target:string,payload:MeshPayload){
    if(this.disposed)return;
    if(this.outgoing.length>=128){this.fail("Too many negotiation messages. Rejoin the meeting.");return;}
    this.outgoing.push({target,payload});
  }
  start(){void this.poll();}
  private async poll(){
    if(this.disposed)return;
    const req=new AbortController(),abort=()=>req.abort();
    this.controller.signal.addEventListener("abort",abort,{once:true});
    const timeout=setTimeout(abort,8000);
    const sent=this.outgoing.splice(0,1);
    try{
      const data=await api.meshExchange(this.meeting,{peerId:this.id,ack:this.ack,media:{mic:!!this.audio,video:this.videoMode},outgoing:sent},req.signal);
      if(this.disposed)return;
      await this.reconcile(data.peers);
      for(const s of data.signals){
        if(s.seq<=this.ack)continue;
        await this.handle(s.from,s.payload);this.ack=s.seq;
      }
      this.update({ready:true});
      this.timer=setTimeout(()=>void this.poll(),this.outgoing.length?500:1200);
    }catch(e){
      if(!this.disposed)this.fail("Meeting connection lost or access expired. "+errorMessage(e)+" Rejoin from the workspace.");
    }finally{clearTimeout(timeout);this.controller.signal.removeEventListener("abort",abort);}
  }
  private async reconcile(incoming:MeshPeerInfo[]){
    const set=new Set(incoming.map(p=>p.id));
    const newPeers=incoming.filter(p=>!this.links.has(p.id));
    if(newPeers.length||[...this.links.keys()].some(id=>!set.has(id)))this.membershipChanged();
    // Never silently extend active capture to newly admitted participants.
    if(newPeers.length&&this.links.size)this.captureGeneration++;
    if(newPeers.length&&this.links.size&&(this.audio||this.video)){
      this.audio?.stop();this.video?.stop();this.audio=null;this.audioStream=null;this.video=null;this.videoMode="off";
      await this.syncAll();this.update({localVideo:null,error:"A participant joined. Turn on media again when ready."});
    }
    for(const [id,link] of this.links)if(!set.has(id)){link.pc.close();this.links.delete(id);this.outgoing=this.outgoing.filter(m=>m.target!==id);}
    for(const info of incoming){
      const old=this.links.get(info.id);
      if(old){old.info=info;continue;}
      await this.setup(info);
    }
    this.update();
  }
  private async setup(info:MeshPeerInfo){
    const pc=new RTCPeerConnection(rtcConfig),link:Link={info,pc,ice:[]};
    this.links.set(info.id,link);
    pc.ontrack=e=>{
      if(!this.active(link))return;
      const stream=new MediaStream([e.track]);
      if(e.track.kind==="audio")link.audio=stream;else link.video=stream;
      e.track.onmute=()=>this.update();e.track.onunmute=()=>this.update();e.track.onended=()=>this.update();
      this.update();
    };
    pc.onicecandidate=e=>{if(this.active(link)&&e.candidate)this.enqueue(info.id,{type:"ice",candidate:e.candidate.toJSON()});};
    pc.onconnectionstatechange=()=>{if(this.active(link))this.update();};
    if(this.id<info.id){
      link.audioSender=pc.addTransceiver("audio",{direction:"sendrecv"}).sender;
      link.videoSender=pc.addTransceiver("video",{direction:"sendrecv"}).sender;
      await this.sync(link);
      await pc.setLocalDescription(await pc.createOffer());
      if(this.active(link)&&pc.localDescription?.sdp)this.enqueue(info.id,{type:"offer",sdp:pc.localDescription.sdp});
    }
  }
  private async handle(from:string,message:MeshPayload){
    const p=this.links.get(from);if(!p||!this.active(p))return;
    try{
      if(message.type==="ice"){
        if(p.pc.remoteDescription)await p.pc.addIceCandidate(message.candidate);
        else if(p.ice.length<100)p.ice.push(message.candidate);
        return;
      }
      if(message.type==="offer"&&this.id>from&&!p.pc.remoteDescription){
        await p.pc.setRemoteDescription({type:"offer",sdp:message.sdp});
        const a=p.pc.getTransceivers().find(t=>t.receiver.track.kind==="audio");
        const v=p.pc.getTransceivers().find(t=>t.receiver.track.kind==="video");
        if(!a||!v)throw Error("Negotiation incomplete");
        a.direction="sendrecv";v.direction="sendrecv";p.audioSender=a.sender;p.videoSender=v.sender;
        await this.sync(p);await p.pc.setLocalDescription(await p.pc.createAnswer());
        if(this.active(p)&&p.pc.localDescription?.sdp)this.enqueue(from,{type:"answer",sdp:p.pc.localDescription.sdp});
      }else if(message.type==="answer"&&this.id<from&&p.pc.signalingState==="have-local-offer"){
        await p.pc.setRemoteDescription({type:"answer",sdp:message.sdp});
      }else return;
      for(const c of p.ice.splice(0))await p.pc.addIceCandidate(c);
    }catch{if(this.active(p)){p.pc.close();this.update({error:"A direct connection could not be negotiated. Rejoin or try another network."});}}
  }
  private sync(link:Link){
    const work=this.serial.then(async()=>{
      if(!this.active(link)||link.pc.signalingState==="closed")return;
      if(link.audioSender)await link.audioSender.replaceTrack(this.audio);
      if(link.videoSender)await link.videoSender.replaceTrack(this.video);
    });
    this.serial=work.catch(()=>{});
    return work;
  }
  private async syncAll(){await Promise.all([...this.links.values()].map(p=>this.sync(p)));}
  private async device(operation:()=>Promise<void>){
    if(this.busy||this.disposed||!this.view.ready)return;
    this.busy=true;this.update({error:""});
    try{await operation();await this.syncAll();}
    catch(e){this.audio?.stop();this.video?.stop();this.audio=null;this.audioStream=null;this.video=null;this.videoMode="off";await this.syncAll().catch(()=>{});this.update({error:errorMessage(e),localVideo:null});}
    finally{this.busy=false;this.update();}
  }
  async toggleMic(){return this.device(async()=>{
    if(this.audio){this.audio.stop();this.audio=null;this.audioStream=null;return;}
    const generation=this.captureGeneration;
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    if(this.disposed||generation!==this.captureGeneration){stream.getTracks().forEach(t=>t.stop());return;}
    this.audio=stream.getAudioTracks()[0]??null;this.audioStream=this.audio?new MediaStream([this.audio]):null;
    const track=this.audio;if(track)track.onended=()=>{if(this.audio===track){this.audio=null;this.audioStream=null;void this.syncAll().catch(()=>{});this.update();}};
  });}
  private async selectVideo(mode:"camera"|"screen"){return this.device(async()=>{
    if(this.videoMode===mode){this.video?.stop();this.video=null;this.videoMode="off";this.update({localVideo:null});return;}
    const generation=this.captureGeneration;
    const stream=mode==="screen"?await navigator.mediaDevices.getDisplayMedia({video:true,audio:false}):await navigator.mediaDevices.getUserMedia({video:{width:{ideal:960,max:1280},height:{ideal:540,max:720},frameRate:{ideal:24,max:30}},audio:false});
    if(this.disposed||generation!==this.captureGeneration){stream.getTracks().forEach(t=>t.stop());return;}
    const track=stream.getVideoTracks()[0];if(!track)throw Error("No video track available.");
    this.video?.stop();this.video=track;this.videoMode=mode;
    track.onended=()=>{if(this.video===track){this.video=null;this.videoMode="off";void this.syncAll().catch(()=>{});this.update({localVideo:null});}};
    this.update({localVideo:new MediaStream([track])});
  });}
  toggleCamera(){return this.selectVideo("camera");}
  toggleScreen(){return this.selectVideo("screen");}
  async diagnostics(){
    const rows=await Promise.all([...this.links.values()].map(async link=>{
      const stats=await link.pc.getStats();let rtt:number|null=null,loss:number|null=null;
      let lost=0,received=0;
      stats.forEach(report=>{
        if(report.type==="candidate-pair"&&report.state==="succeeded"&&report.nominated&&typeof report.currentRoundTripTime==="number")rtt=Math.round(report.currentRoundTripTime*1000);
        if(report.type==="inbound-rtp"&&typeof report.packetsReceived==="number"){received+=report.packetsReceived;lost+=Math.max(0,report.packetsLost||0);}
      });
      if(received+lost>0)loss=Math.round(1000*lost/(received+lost))/10;
      return {id:link.info.id,employeeId:link.info.employeeId,state:link.pc.connectionState,rtt,loss};
    }));
    return rows;
  }
  private fail(message:string){this.update({ready:false,error:message,localVideo:null});this.dispose();this.notify({...initialMeshView,error:message});}
  dispose(){
    if(this.disposed)return;
    this.disposed=true;this.controller.abort();if(this.timer)clearTimeout(this.timer);
    this.audio?.stop();this.video?.stop();this.audio=null;this.audioStream=null;this.video=null;
    for(const p of this.links.values())p.pc.close();this.links.clear();this.outgoing=[];
    void api.meshLeave(this.meeting,this.id).catch(()=>{});
  }
}
