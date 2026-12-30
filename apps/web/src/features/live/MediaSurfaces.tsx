import { useEffect, useRef } from "react";
import { ConnectionQuality, Track } from "livekit-client";
import type { Participant, TrackPublication, Track as MediaTrack } from "livekit-client";
import { Mic, MicOff, Wifi } from "lucide-react";
import { nameOf } from "../../api";

/** Only show a live, unmuted publication. A stopped camera must not leave a stale frame. */
export function trackOf(participant: Participant, source: Track.Source): TrackPublication | undefined {
  const publication = participant.getTrackPublication(source);
  return publication?.track && !publication.isMuted ? publication : undefined;
}

export function VideoSurface({ track, screen, local }: { track: MediaTrack; screen: boolean; local: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    element.muted = true;
    return () => { track.detach(element); element.srcObject = null; };
  }, [track]);
  return <video ref={ref} autoPlay playsInline muted
    className={screen ? "presentation-video" : local ? "local-camera" : "remote-camera"}
    aria-label={screen ? "Shared screen" : "Camera video"}/>;
}

export function AudioSurface({ track }: { track: MediaTrack }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => { track.detach(element); element.srcObject = null; };
  }, [track]);
  return <audio ref={ref} autoPlay/>;
}

export function PersonTile({ participant, local, active }: { participant: Participant; local: boolean; active: boolean }) {
  const camera = trackOf(participant, Track.Source.Camera);
  const cameraPublication = participant.getTrackPublication(Track.Source.Camera);
  const microphone = participant.getTrackPublication(Track.Source.Microphone);
  const name = nameOf(participant.name || participant.identity);
  const quality = participant.connectionQuality;
  const muted = !microphone || microphone.isMuted;
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map(word => word[0]).join("").toUpperCase();
  return <div className={`live-tile ${active ? "speaking" : ""}`} data-participant={participant.identity}>
    {camera?.track ? <VideoSurface track={camera.track} screen={false} local={local}/> :
      <div className="live-avatar-stage">
        <div className="live-avatar" aria-hidden="true">{initials}</div>
        <strong>{name}</strong><small>{cameraPublication && !cameraPublication.isMuted ? "Video unavailable" : "Camera off"}</small>
      </div>}
    <div className="live-tile-name">
      <span>{name}{local ? " (you)" : ""}</span>
      {muted ? <MicOff size={16} aria-label="Microphone muted"/> : <Mic size={16} aria-label="Microphone active"/>}
    </div>
    <div className="quality-pill" title={"Connection quality: " + quality}>
      <Wifi size={14}/>{quality === ConnectionQuality.Unknown ? "Connecting" : quality}
    </div>
  </div>;
}
