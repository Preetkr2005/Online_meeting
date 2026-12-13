import { useEffect, useRef, useState } from "react";
import WebRTCManager from "./WebRtcManager";

const useWebRTC = (socket, meetingCode, username) => {

    const [localStream, setLocalStream] = useState(null);
    const [remoteStreams, setRemoteStreams] = useState({});

    const managerRef = useRef(null);

    useEffect(() => {

        if (!socket || !meetingCode) return;

        let active = true;
        let mediaStream;

        const startMeeting = async () => {

            try {

                // 1. Access camera and microphone
                mediaStream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: true
                });

                if (!active) {
                    mediaStream.getTracks().forEach(track => track.stop());
                    return;
                }

                setLocalStream(mediaStream);

                // 2. Create WebRTC manager
                const manager = new WebRTCManager(
                    socket,
                    mediaStream,
                    (remoteSocketId, stream, username) => {

                        setRemoteStreams(previous => {

                            const updated = { ...previous };

                            if (stream) {

                                updated[remoteSocketId] = {
                                    stream,
                                    username: username || "Participant"
                                };

                            } else {

                                delete updated[remoteSocketId];

                            }

                            return updated;
                        });

                    }
                );

                managerRef.current = manager;

                // 3. Receive existing participants
                const handleExistingPeers = (participants) => {

                    participants.forEach(participant => {

                        const socketId =
                            typeof participant === "string"
                                ? participant
                                : participant.socketId;

                        const username =
                            typeof participant === "string"
                                ? "Participant"
                                : participant.username;

                        if (!socketId) return;

                        manager.setParticipantName(
                            socketId,
                            username || "Participant"
                        );

                        manager.createOffer(socketId);

                    });

                };

                // 4. Handle a new participant joining
                const handleUserJoined = ({ socketId, username }) => {

                    if (!socketId) return;

                    console.log("New participant joined:", username);

                    manager.setParticipantName(
                        socketId,
                        username || "Participant"
                    );

                    // Do not create an offer here.
                    // The new participant initiates the connection.

                };

                // 5. Receive WebRTC offer
                const handleOffer = async ({ from, offer }) => {

                    try {

                        await manager.handleOffer(from, offer);

                    } catch (error) {

                        console.error("Error handling offer:", error);

                    }

                };

                // 6. Receive WebRTC answer
                const handleAnswer = async ({ from, answer }) => {

                    try {

                        await manager.handleAnswer(from, answer);

                    } catch (error) {

                        console.error("Error handling answer:", error);

                    }

                };

                // 7. Receive ICE candidate
                const handleIceCandidate = async ({ from, candidate }) => {

                    try {

                        await manager.handleIceCandidate(
                            from,
                            candidate
                        );

                    } catch (error) {

                        console.error("Error handling ICE candidate:", error);

                    }

                };

                // 8. Handle participant leaving
                const handleUserLeft = ({ socketId }) => {

                    if (!socketId) return;

                    console.log("Participant left:", socketId);

                    manager.closePeerConnection(socketId);

                };

                // 9. Register listeners before joining
                socket.on("existing_peers", handleExistingPeers);
                socket.on("user_joined", handleUserJoined);
                socket.on("webrtc_offer", handleOffer);
                socket.on("webrtc_answer", handleAnswer);
                socket.on("webrtc_ice_candidate", handleIceCandidate);
                socket.on("user_left", handleUserLeft);

                // 10. Join meeting room
                socket.emit("join_meeting", { meetingCode, username });

            } catch (error) {

                console.error(
                    "WebRTC initialization failed:",
                    error
                );

            }

        };

        startMeeting();

        // 11. Cleanup
        return () => {

            active = false;

            socket.emit("leave_meeting", { meetingCode });

            socket.off("existing_peers");
            socket.off("user_joined");
            socket.off("webrtc_offer");
            socket.off("webrtc_answer");
            socket.off("webrtc_ice_candidate");
            socket.off("user_left");

            if (managerRef.current) {

                managerRef.current.cleanup();
                managerRef.current = null;

            }

            if (mediaStream) {

                mediaStream.getTracks().forEach(track => track.stop());

            }

            setLocalStream(null);
            setRemoteStreams({});

        };

    }, [socket, meetingCode]);

    return {
        localStream,
        remoteStreams
    };

};

export default useWebRTC;
