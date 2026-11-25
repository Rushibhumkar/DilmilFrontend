import { themeColors } from "../const/color";
// WebRTCComponent.js
import React, { useEffect, useRef, useState } from "react";
import { View, StyleSheet, Text, TouchableOpacity, Platform } from "react-native";
import {
  RTCView,
  RTCPeerConnection,
  RTCSessionDescription,
  RTCIceCandidate,
  mediaDevices,
} from "react-native-webrtc";
import { useSocket } from "../services/SocketContext";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { useToast } from "react-native-toast-notifications";
import InCallManager from "react-native-incall-manager";
import { ensureCallPermissions } from "../utils/callPermissions";
const iceServers = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

const WebRTCComponent = () => {
  const { socket } = useSocket();
  const { from_, to_, chatID, callId, isCaller, status_, currentUser_ } =
    useLocalSearchParams();
  const isCallerBool = isCaller === true || String(isCaller) === "true";
  const currentUser = useMemo(
    () => JSON.parse(currentUser_ || "{}"),
    [currentUser_]
  );
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [status, setStatus] = useState(
    status_ ? status_ : isCallerBool ? "Calling..." : "Ringing..."
  );
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const speakerEnabled = useRef(true);
  const audioSessionStarted = useRef(false);
  const [isConnected, setIsConnected] = useState(false);
  const [localStreamURL, setLocalStreamURL] = useState(null);
  const [remoteStreamURL, setRemoteStreamURL] = useState(null);
  const [isVideoPaused, setIsVideoPaused] = useState(false);
  const [remoteCameraOff, setRemoteCameraOff] = useState(false);
  const [remoteMicMuted, setRemoteMicMuted] = useState(false);
  const mediaState = useRef({ cameraEnabled: true, microphoneEnabled: true });
  const mediaChannel = useRef(null);
  const pc = useRef(null);
  const [isCalling, setIsCalling] = useState(false);
  const toast = useToast();
  // const from = "0ddc7770-bb8f-4308-aad5-4e483770fd07";
  // const to = "5c7a9f53-fe61-4b11-afaf-0d465c7a6b04";

  // const to = "0ddc7770-bb8f-4308-aad5-4e483770fd07";
  // const from = "5c7a9f53-fe61-4b11-afaf-0d465c7a6b04";
  const from = from_;
  const to = to_;

  // const chatID = "036b2676-6e03-4b34-aedf-ae4efcd3ffca";

  const requestPermissions = ensureCallPermissions;

  const localMedia = useRef(null);
  const remoteMedia = useRef(null);
  const pendingCandidates = useRef([]);
  const ended = useRef(false);
  const starting = useRef(false);
  const callTimer = useRef(null);

  const cleanup = (navigate = true) => {
    if (ended.current) return;
    ended.current = true;
    clearTimeout(callTimer.current);
    if (mediaChannel.current) {
      mediaChannel.current.onopen = null;
      mediaChannel.current.onmessage = null;
      mediaChannel.current.close();
      mediaChannel.current = null;
    }
    const peer = pc.current;
    pc.current = null;
    if (peer) {
      peer.onicecandidate = null;
      peer.ontrack = null;
      peer.ondatachannel = null;
      peer.onconnectionstatechange = null;
      peer.oniceconnectionstatechange = null;
      peer.close();
    }
    localMedia.current?.getTracks().forEach((track) => track.stop());
    remoteMedia.current?.getTracks().forEach((track) => track.stop());
    localMedia.current = null;
    remoteMedia.current = null;
    pendingCandidates.current = [];
    if (audioSessionStarted.current) {
      InCallManager.stop();
      audioSessionStarted.current = false;
    }
    if (navigate) {
      setLocalStream(null);
      setRemoteStream(null);
      setLocalStreamURL(null);
      setRemoteStreamURL(null);
      setIsCalling(false);
      setIsConnected(false);
      setStatus("Disconnected");
      if (router.canGoBack()) router.back();
    }
  };

  const failCall = (message) => {
    if (ended.current) return;
    if (message !== "Camera and microphone permissions are required.") {
      toast.show(message, { type: "danger", placement: "top" });
    }
    socket?.emit("user-video-call-disconnect", { from, to });
    cleanup();
  };

  // Send control state over the existing peer connection, without a backend event.
  const publishMediaState = () => {
    const channel = mediaChannel.current;
    if (channel?.readyState === "open") {
      channel.send(JSON.stringify({ type: "media-state", ...mediaState.current }));
    }
  };

  const attachMediaChannel = (channel) => {
    if (channel.label !== "call-media-state") return;
    mediaChannel.current = channel;
    channel.onopen = publishMediaState;
    channel.onmessage = ({ data }) => {
      if (ended.current) return;
      try {
        const state = JSON.parse(data);
        if (state.type !== "media-state") return;
        if (typeof state.cameraEnabled === "boolean") setRemoteCameraOff(!state.cameraEnabled);
        if (typeof state.microphoneEnabled === "boolean") setRemoteMicMuted(!state.microphoneEnabled);
      } catch { /* Ignore unrelated or malformed control messages. */ }
    };
    publishMediaState();
  };

  const createPeerConnection = (stream) => {
    const peer = new RTCPeerConnection(iceServers);
    pc.current = peer;
    peer.ondatachannel = ({ channel }) => attachMediaChannel(channel);
    if (isCallerBool) attachMediaChannel(peer.createDataChannel("call-media-state"));
    stream.getTracks().forEach((track) => peer.addTrack(track, stream));
    peer.onicecandidate = ({ candidate }) => {
      if (candidate && !ended.current) socket?.emit("icecandidate", { to, candidate });
    };
    peer.ontrack = (event) => {
      const remote = event.streams[0];
      if (remote && !ended.current) {
        remoteMedia.current = remote;
        setRemoteStream(remote);
        setRemoteStreamURL(remote.toURL());
      }
    };
    const updateConnection = () => {
      if (ended.current) return;
      if (peer.connectionState === "connected" ||
          ["connected", "completed"].includes(peer.iceConnectionState)) {
        clearTimeout(callTimer.current);
        setStatus("Connected");
        setIsConnected(true);
      } else if (peer.connectionState === "failed" || peer.iceConnectionState === "failed") {
        failCall("Video connection failed. Please try again.");
      }
    };
    peer.onconnectionstatechange = updateConnection;
    peer.oniceconnectionstatechange = updateConnection;
    return peer;
  };

  const prepareMedia = async () => {
    if (pc.current) return pc.current;
    if (!(await requestPermissions())) throw new Error("Camera and microphone permissions are required.");
    if (ended.current) throw new Error("Call ended");
    if (!audioSessionStarted.current) {
      InCallManager.start({ media: "video" });
      audioSessionStarted.current = true;
      speakerEnabled.current = true;
      setIsSpeakerOn(true);
      InCallManager.setForceSpeakerphoneOn(true);
    }
    const stream = await mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: { facingMode: "user", width: 640, height: 480, frameRate: 30 },
    });
    if (ended.current) {
      stream.getTracks().forEach((track) => track.stop());
      throw new Error("Call ended");
    }
    stream.getAudioTracks().forEach((track) => { track.enabled = mediaState.current.microphoneEnabled; });
    stream.getVideoTracks().forEach((track) => { track.enabled = mediaState.current.cameraEnabled; });
    localMedia.current = stream;
    setLocalStream(stream);
    setLocalStreamURL(stream.toURL());
    return createPeerConnection(stream);
  };

  const flushCandidates = async (peer) => {
    while (pendingCandidates.current.length && !ended.current) {
      await peer.addIceCandidate(new RTCIceCandidate(pendingCandidates.current.shift()));
    }
  };

  const startCall = async () => {
    if (starting.current || ended.current) return;
    if (!socket?.connected) {
      failCall("Call server is disconnected. Please reconnect and try again.");
      return;
    }
    starting.current = true;
    try {
      await prepareMedia();
      if (ended.current) return;
      socket.emit("start-call", {
        from, to, chatID,
        userName: `${currentUser.userFirstName || ""} ${currentUser.userSurname || ""}`.trim(),
      });
      setIsCalling(true);
      setStatus("Calling...");
    } catch (error) {
      failCall(error.message || "Unable to access camera or microphone.");
    }
  };

  useEffect(() => {
    if (!socket || !from || !to) return;
    ended.current = false;
    starting.current = false;
    const handlers = {
      "call-accepted": async (data) => {
        if (!isCallerBool || ended.current || (data?.from && data.from !== to)) return;
        try {
          const peer = pc.current;
          if (!peer || peer.localDescription) return;
          setStatus("Connecting...");
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);
          if (!ended.current) socket.emit("send-offer", { from, to, offer: peer.localDescription });
        } catch { failCall("Unable to start video connection."); }
      },
      offer: async ({ from: sender, offer }) => {
        if (isCallerBool || sender !== to || ended.current) return;
        try {
          const peer = await prepareMedia();
          await peer.setRemoteDescription(new RTCSessionDescription(offer));
          await flushCandidates(peer);
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          if (!ended.current) socket.emit("answer", { from, to: sender, answer: peer.localDescription });
        } catch { failCall("Unable to answer video call."); }
      },
      answer: async ({ answer }) => {
        if (!isCallerBool || ended.current) return;
        try {
          const peer = pc.current;
          if (!peer || peer.signalingState !== "have-local-offer") return;
          await peer.setRemoteDescription(new RTCSessionDescription(answer));
          await flushCandidates(peer);
        } catch { failCall("Unable to complete video connection."); }
      },
      icecandidate: async (candidate) => {
        if (!candidate || ended.current) return;
        const peer = pc.current;
        if (!peer?.remoteDescription) {
          pendingCandidates.current.push(candidate);
          return;
        }
        try { await peer.addIceCandidate(new RTCIceCandidate(candidate)); }
        catch { failCall("Unable to establish video connection."); }
      },
      "call-unavailable": (data) => {
        if (["push-token-missing", "push-token-expired"].includes(data?.reason)) {
          failCall("Ask the recipient to open Dilmil and allow notifications for incoming calls.");
        } else if (data?.reason === "push-unavailable") {
          failCall("The call notification could not be delivered. Try again in a moment.");
        } else {
          failCall("User is offline.");
        }
      },
      "call-rejected": () => cleanup(),
      "user-video-call-disconnect": () => cleanup(),
      "end-call": () => cleanup(),
      "call-ended": () => cleanup(),
      "call-disconnected": () => cleanup(),
      disconnect: () => failCall("Call server disconnected."),
    };
    Object.entries(handlers).forEach(([event, handler]) => socket.on(event, handler));
    socket.emit("joinRoom", { chatID });
    callTimer.current = setTimeout(() => failCall("Call was not connected. Please try again."), 45000);
    if (isCallerBool) {
      startCall();
    } else {
      // Accept only after signalling listeners and local media are ready.
      prepareMedia().then(() => {
        if (!ended.current) {
          setStatus("Connecting...");
          socket.emit("accept-call", { from, to, callId });
        }
      }).catch((error) => failCall(error.message || "Unable to access camera or microphone."));
    }
    return () => {
      Object.entries(handlers).forEach(([event, handler]) => socket.off(event, handler));
      if (!ended.current) socket.emit("user-video-call-disconnect", { from, to });
      cleanup(false);
    };
  }, [socket, from, to, chatID]);

  const endCall = () => {
    socket?.emit("user-video-call-disconnect", { from, to });
    cleanup();
  };
  const toggleSpeaker = () => {
    if (!audioSessionStarted.current || ended.current) return;
    const enabled = !speakerEnabled.current;
    InCallManager.setForceSpeakerphoneOn(enabled);
    speakerEnabled.current = enabled;
    setIsSpeakerOn(enabled);
  };

  const toggleMute = () => {
    const tracks = localMedia.current?.getAudioTracks().filter((track) => track.readyState === "live") || [];
    if (!tracks.length) return;
    const enabled = !mediaState.current.microphoneEnabled;
    tracks.forEach((track) => { track.enabled = enabled; });
    mediaState.current.microphoneEnabled = enabled;
    setIsMuted(!enabled);
    publishMediaState();
  };

  const switchCamera = () => {
    const videoTrack = localStream?.getVideoTracks?.()[0];
    if (videoTrack && videoTrack._switchCamera) {
      videoTrack._switchCamera();
    }
  };

  const toggleVideo = () => {
    const tracks = localMedia.current?.getVideoTracks().filter((track) => track.readyState === "live") || [];
    if (!tracks.length) return;
    const enabled = !mediaState.current.cameraEnabled;
    tracks.forEach((track) => { track.enabled = enabled; });
    mediaState.current.cameraEnabled = enabled;
    setIsVideoPaused(!enabled);
    publishMediaState();
  };

  return (
    <View style={styles.container}>
      {/* Call Status */}
      <View style={styles.statusContainer}>
        <Text style={styles.statusText}>{status}{remoteMicMuted ? " · Microphone muted" : ""}</Text>
      </View>

      {/* Remote Video */}
      {remoteStreamURL && !remoteCameraOff ? (
        <RTCView
          style={styles.remoteVideo}
          streamURL={remoteStreamURL}
          mirror={false}
          zOrder={0}
          objectFit="cover"
        />
      ) : (
        <View style={styles.placeholderContainer}>
          <Text style={styles.placeholderText}>
            {remoteCameraOff ? "Camera is off" : "Waiting for remote video..."}
          </Text>
        </View>
      )}

      {/* Local Video */}
      {localStreamURL && !isVideoPaused && (
        <RTCView
          style={styles.localVideo}
          streamURL={localStreamURL}
          objectFit="cover"
          mirror={true}
          zOrder={1}
        />
      )}

      {localStreamURL && isVideoPaused && (
        <View style={[styles.localVideo, styles.cameraOffPreview]}>
          <Ionicons name="videocam-off" size={28} color={"#ffffff"} />
          <Text style={styles.statusText}>Camera off</Text>
        </View>
      )}

      {/* Controls */}
      <View style={styles.controlsContainer}>
        {/* Mute */}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={isMuted ? "Unmute microphone" : "Mute microphone"}
          accessibilityState={{ disabled: !localStreamURL, selected: isMuted }} disabled={!localStreamURL}
          style={[styles.controlButton, isMuted && styles.controlOff]} onPress={toggleMute}>
          <Ionicons name={isMuted ? "mic-off" : "mic"} size={28} color={"#ffffff"} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.controlButton, isSpeakerOn && styles.speakerActive]}
          accessibilityRole="button"
          accessibilityLabel={isSpeakerOn ? "Turn speaker off" : "Turn speaker on"}
          accessibilityState={{ selected: isSpeakerOn, disabled: !localStreamURL }}
          disabled={!localStreamURL}
          onPress={toggleSpeaker}
        >
          <Ionicons name={isSpeakerOn ? "volume-high" : "ear-outline"} size={24} color={"#ffffff"} />
          <Text style={styles.controlLabel}>{isSpeakerOn ? "Speaker" : "Earpiece"}</Text>
        </TouchableOpacity>
        {/* Switch Camera */}
        <TouchableOpacity style={styles.controlButton} accessibilityRole="button" accessibilityLabel="Switch camera" disabled={!localStreamURL || isVideoPaused} onPress={switchCamera}>
          <Ionicons name="camera-reverse" size={28} color={"#ffffff"} />
        </TouchableOpacity>
        {/* Toggle Video */}
        <TouchableOpacity style={[styles.controlButton, isVideoPaused && styles.controlOff]} accessibilityRole="button"
          accessibilityLabel={isVideoPaused ? "Turn camera on" : "Turn camera off"}
          accessibilityState={{ disabled: !localStreamURL, selected: isVideoPaused }} disabled={!localStreamURL} onPress={toggleVideo}>
          <Ionicons
            name={isVideoPaused ? "videocam-off" : "videocam"}
            size={28}
            color={"#ffffff"}
          />
        </TouchableOpacity>
        {/* End Call */}
        <TouchableOpacity
          style={[styles.controlButton, styles.endButton]}
          accessibilityRole="button" accessibilityLabel="End call" onPress={endCall}
        >
          <Ionicons name="call" size={28} color={"#ffffff"} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  statusContainer: {
    position: "absolute",
    top: 40,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingVertical: 8,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 20,
    zIndex: 10,
  },
  statusText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  remoteVideo: {
    flex: 1,
    width: "100%",
    height: "100%",
  },
  placeholderContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  placeholderText: {
    color: "#888",
    fontSize: 18,
  },
  localVideo: {
    position: "absolute",
    bottom: 100,
    right: 20,
    width: 120,
    height: 160,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#fff",
  },
  controlsContainer: {
    position: "absolute",
    bottom: 30,
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-around",
    paddingHorizontal: 12,
    gap: 6,
  },
  controlButton: {
    backgroundColor: "rgba(0,0,0,0.6)",
    padding: 14,
    borderRadius: 50,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  speakerActive: { backgroundColor: themeColors.color4 },
  controlLabel: { color: "white", fontSize: 10, lineHeight: 14, marginTop: 4 },
  cameraOffPreview: { backgroundColor: "#2A1E24", alignItems: "center", justifyContent: "center", gap: 8 },
  controlOff: { backgroundColor: "#e93e3e" },
  endButton: {
    backgroundColor: "#e93e3e",
  },
});

export default WebRTCComponent;
