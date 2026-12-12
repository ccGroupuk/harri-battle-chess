import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Video, VideoOff, Mic, MicOff, PhoneOff, ChevronDown, ChevronUp } from "lucide-react";

// Video chat in the corner of a friend match.
// - Only shown in matches started from a friend challenge.
// - Nobody is on camera until they press the button themselves.
// - Video and sound go straight between the two devices (WebRTC); the game's
//   server only passes the short "how to connect" messages and stores nothing.

type CallState = "off" | "waiting" | "invited" | "connecting" | "live" | "failed";

interface Signal {
  t: "ready" | "offer" | "answer" | "ice" | "bye";
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

const ICE_SERVERS: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

export function VideoCall({
  gameId,
  playerId,
  myColor,
  friendName,
}: {
  gameId: string;
  playerId: string;
  myColor: "w" | "b";
  friendName: string;
}) {
  const [state, setState] = useState<CallState>("off");
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [small, setSmall] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const localRef = useRef<HTMLVideoElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const pc = useRef<RTCPeerConnection | null>(null);
  const meReady = useRef(false);
  const friendReady = useRef(false);
  const pendingIce = useRef<RTCIceCandidateInit[]>([]);

  const send = (data: Signal) =>
    fetch("/api/online/rtc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameId, playerId, data }),
    }).catch(() => undefined);

  const closePeer = () => {
    pc.current?.close();
    pc.current = null;
    pendingIce.current = [];
    if (remoteRef.current) remoteRef.current.srcObject = null;
  };

  const stopCamera = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (localRef.current) localRef.current.srcObject = null;
  };

  const makePeer = () => {
    closePeer();
    const p = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    stream.current?.getTracks().forEach((t) => p.addTrack(t, stream.current!));
    p.onicecandidate = (e) => {
      if (e.candidate) send({ t: "ice", candidate: e.candidate.toJSON() });
    };
    p.ontrack = (e) => {
      if (remoteRef.current && e.streams[0]) remoteRef.current.srcObject = e.streams[0];
      setState("live");
    };
    p.onconnectionstatechange = () => {
      if (p.connectionState === "failed") {
        setState("failed");
        setError("Couldn't connect the video. One of your networks may be blocking video calls.");
      }
    };
    pc.current = p;
    return p;
  };

  // White starts the call once both players have their cameras on.
  const maybeStart = async () => {
    if (!meReady.current || !friendReady.current || myColor !== "w") return;
    setState("connecting");
    const p = makePeer();
    const offer = await p.createOffer();
    await p.setLocalDescription(offer);
    send({ t: "offer", sdp: offer });
  };

  const flushIce = async () => {
    for (const c of pendingIce.current) await pc.current?.addIceCandidate(c).catch(() => undefined);
    pendingIce.current = [];
  };

  // Messages from the other player
  useEffect(() => {
    const onSignal = async (ev: Event) => {
      const msg = (ev as CustomEvent<Signal>).detail;
      if (!msg || typeof msg !== "object") return;
      try {
        if (msg.t === "ready") {
          friendReady.current = true;
          if (!meReady.current) setState("invited"); // ask me to join
          else if (myColor === "w") maybeStart(); // both on: White starts the call
          else setState("connecting"); // both on: wait for White's offer
        } else if (msg.t === "offer" && msg.sdp && meReady.current) {
          setState("connecting");
          const p = makePeer();
          await p.setRemoteDescription(msg.sdp);
          await flushIce();
          const answer = await p.createAnswer();
          await p.setLocalDescription(answer);
          send({ t: "answer", sdp: answer });
        } else if (msg.t === "answer" && msg.sdp && pc.current) {
          await pc.current.setRemoteDescription(msg.sdp);
          await flushIce();
        } else if (msg.t === "ice" && msg.candidate) {
          if (pc.current?.remoteDescription) await pc.current.addIceCandidate(msg.candidate).catch(() => undefined);
          else pendingIce.current.push(msg.candidate);
        } else if (msg.t === "bye") {
          friendReady.current = false;
          closePeer();
          setState(meReady.current ? "waiting" : "off");
        }
      } catch {
        setState("failed");
        setError("Something went wrong with the video call.");
      }
    };
    window.addEventListener("hbc-rtc", onSignal);
    return () => window.removeEventListener("hbc-rtc", onSignal);
  }, [myColor]);

  // Hang up when leaving the match
  useEffect(
    () => () => {
      if (meReady.current) send({ t: "bye" });
      closePeer();
      stopCamera();
    },
    [],
  );

  const turnOn = async () => {
    setError(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: "user" },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      stream.current = s;
      if (localRef.current) localRef.current.srcObject = s;
      meReady.current = true;
      setMicOn(true);
      setCamOn(true);
      setState(friendReady.current ? "connecting" : "waiting");
      await send({ t: "ready" });
      maybeStart();
    } catch {
      setError("Camera or microphone blocked. Allow them in your browser to video chat.");
    }
  };

  const hangUp = () => {
    send({ t: "bye" });
    meReady.current = false;
    closePeer();
    stopCamera();
    setState(friendReady.current ? "invited" : "off");
  };

  const toggleMic = () => {
    const on = !micOn;
    stream.current?.getAudioTracks().forEach((t) => (t.enabled = on));
    setMicOn(on);
  };
  const toggleCam = () => {
    const on = !camOn;
    stream.current?.getVideoTracks().forEach((t) => (t.enabled = on));
    setCamOn(on);
  };

  // keep the local preview attached after re-renders
  useEffect(() => {
    if (localRef.current && stream.current && localRef.current.srcObject !== stream.current) {
      localRef.current.srcObject = stream.current;
    }
  });

  const onCall = state === "waiting" || state === "connecting" || state === "live" || state === "failed";

  return (
    <div className="fixed bottom-3 left-3 z-[70] w-[min(78vw,260px)]" data-testid="video-call">
      <div className="rounded-2xl border-2 border-sky-400/60 bg-zinc-950/95 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-3 py-1.5 bg-sky-500/15">
          <span className="text-xs font-bold flex items-center gap-1.5">
            <Video className="w-3.5 h-3.5 text-sky-300" />
            {state === "live" ? `On call with ${friendName}` : "Video chat"}
          </span>
          <button onClick={() => setSmall(!small)} className="text-muted-foreground hover:text-foreground" aria-label={small ? "Show video" : "Shrink video"}>
            {small ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        <div className={small ? "hidden" : ""}>
          {/* Video area (kept mounted so the streams stay attached) */}
          <div className={`relative bg-black aspect-[4/3] ${onCall ? "" : "hidden"}`}>
            <video ref={remoteRef} autoPlay playsInline className="w-full h-full object-cover" data-testid="video-remote" />
            {state !== "live" && (
              <div className="absolute inset-0 flex items-center justify-center text-center text-xs text-zinc-300 p-3">
                {state === "waiting" && `Waiting for ${friendName} to turn their camera on...`}
                {state === "connecting" && "Connecting..."}
                {state === "failed" && "Video couldn't connect."}
              </div>
            )}
            <video
              ref={localRef}
              autoPlay
              playsInline
              muted
              className={`absolute bottom-1.5 right-1.5 w-[34%] aspect-[4/3] object-cover rounded-md border border-white/40 bg-zinc-800 -scale-x-100 ${camOn ? "" : "opacity-0"}`}
              data-testid="video-local"
            />
          </div>

          <div className="p-2.5 space-y-2">
            {state === "off" && (
              <Button onClick={turnOn} className="w-full bg-sky-600 hover:bg-sky-500 font-bold" data-testid="button-video-start">
                <Video className="w-4 h-4 mr-1.5" /> Video call {friendName}
              </Button>
            )}
            {state === "invited" && (
              <div className="space-y-2">
                <p className="text-xs text-center text-sky-200">{friendName} wants to video chat!</p>
                <Button onClick={turnOn} className="w-full bg-green-600 hover:bg-green-500 font-bold" data-testid="button-video-join">
                  <Video className="w-4 h-4 mr-1.5" /> Join video
                </Button>
              </div>
            )}
            {onCall && (
              <div className="grid grid-cols-3 gap-1.5">
                <Button size="sm" variant={micOn ? "outline" : "destructive"} onClick={toggleMic} title={micOn ? "Mute" : "Unmute"} data-testid="button-video-mic">
                  {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                </Button>
                <Button size="sm" variant={camOn ? "outline" : "destructive"} onClick={toggleCam} title={camOn ? "Camera off" : "Camera on"} data-testid="button-video-cam">
                  {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                </Button>
                <Button size="sm" variant="destructive" onClick={hangUp} title="Hang up" data-testid="button-video-hangup">
                  <PhoneOff className="w-4 h-4" />
                </Button>
              </div>
            )}
            {error && <p className="text-[11px] text-red-300 text-center">{error}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
