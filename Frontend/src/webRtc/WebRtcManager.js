
import { rtcConfiguration } from "./Configuration";

class WebRTCManager {

    constructor(socket, localStream, onRemoteStream) {
        this.socket = socket;
        this.localStream = localStream;
        this.onRemoteStream = onRemoteStream;

        // Store peer connections
        this.peerConnections = new Map();

        // Store pending ICE candidates
        this.pendingCandidates = new Map();

        // Store participant usernames
        this.participantNames = new Map();
    }

    // Save participant username
    setParticipantName(remoteSocketId, username) {

        this.participantNames.set(remoteSocketId, username);

    }

    // Create or return an existing peer connection
    createPeerConnection(remoteSocketId) {

        if (this.peerConnections.has(remoteSocketId)) {
            return this.peerConnections.get(remoteSocketId);
        }

        const peerConnection = new RTCPeerConnection(
            rtcConfiguration
        );

        // Add local audio and video tracks
        this.localStream.getTracks().forEach(track => {
            peerConnection.addTrack(track, this.localStream);
        });

        // Receive remote audio and video
        peerConnection.ontrack = (event) => {

            const remoteStream = event.streams[0];

            if (remoteStream) {

                const username =
                    this.participantNames.get(remoteSocketId) || "Participant";

                this.onRemoteStream(
                    remoteSocketId,
                    remoteStream,
                    username
                );
            }
        };

        // Send ICE candidates
        peerConnection.onicecandidate = (event) => {

            if (event.candidate) {

                this.socket.emit("webrtc_ice_candidate", {
                    to: remoteSocketId,
                    candidate: event.candidate
                });
            }
        };

        // Monitor connection state
        peerConnection.onconnectionstatechange = () => {

            console.log(
                `Connection with ${remoteSocketId}:`,
                peerConnection.connectionState
            );

            if (
                peerConnection.connectionState === "failed" ||
                peerConnection.connectionState === "closed"
            ) {
                this.closePeerConnection(remoteSocketId);
            }
        };

        this.peerConnections.set(
            remoteSocketId,
            peerConnection
        );

        return peerConnection;
    }

    // Create an offer
    async createOffer(remoteSocketId) {

        try {

            const peerConnection =
                this.createPeerConnection(remoteSocketId);

            if (peerConnection.signalingState !== "stable") {
                console.warn(
                    "Cannot create offer. Current state:",
                    peerConnection.signalingState
                );
                return;
            }

            const offer = await peerConnection.createOffer();

            await peerConnection.setLocalDescription(offer);

            this.socket.emit("webrtc_offer", {
                to: remoteSocketId,
                offer: peerConnection.localDescription
            });

        } catch (error) {

            console.error("Error creating offer:", error);

        }
    }

    // Receive offer and create answer
    async handleOffer(remoteSocketId, offer) {

        try {

            const peerConnection =
                this.createPeerConnection(remoteSocketId);

            if (peerConnection.signalingState !== "stable") {
                console.warn(
                    "Cannot handle offer. Current state:",
                    peerConnection.signalingState
                );
                return;
            }

            await peerConnection.setRemoteDescription(
                new RTCSessionDescription(offer)
            );

            await this.processPendingCandidates(remoteSocketId);

            const answer = await peerConnection.createAnswer();

            await peerConnection.setLocalDescription(answer);

            this.socket.emit("webrtc_answer", {
                to: remoteSocketId,
                answer: peerConnection.localDescription
            });

        } catch (error) {

            console.error("Error handling offer:", error);

        }
    }

    // Receive answer
    async handleAnswer(remoteSocketId, answer) {

        try {

            const peerConnection =
                this.peerConnections.get(remoteSocketId);

            if (!peerConnection) {
                console.warn("Peer connection not found:", remoteSocketId);
                return;
            }

            if (peerConnection.signalingState !== "have-local-offer") {

                console.warn(
                    "Ignoring unexpected answer from:",
                    remoteSocketId,
                    "Current state:",
                    peerConnection.signalingState
                );

                return;
            }

            await peerConnection.setRemoteDescription(
                new RTCSessionDescription(answer)
            );

            await this.processPendingCandidates(remoteSocketId);

        } catch (error) {

            console.error("Error handling answer:", error);

        }
    }

    // Receive ICE candidate
    async handleIceCandidate(remoteSocketId, candidate) {

        try {

            const peerConnection =
                this.peerConnections.get(remoteSocketId);

            if (!peerConnection) {
                console.warn("Peer connection not found for ICE:", remoteSocketId);
                return;
            }

            if (peerConnection.remoteDescription) {

                await peerConnection.addIceCandidate(
                    new RTCIceCandidate(candidate)
                );

            } else {

                if (!this.pendingCandidates.has(remoteSocketId)) {
                    this.pendingCandidates.set(remoteSocketId, []);
                }

                this.pendingCandidates
                    .get(remoteSocketId)
                    .push(candidate);
            }

        } catch (error) {

            console.error("Error adding ICE candidate:", error);

        }
    }

    // Process pending ICE candidates
    async processPendingCandidates(remoteSocketId) {

        const candidates =
            this.pendingCandidates.get(remoteSocketId) || [];

        const peerConnection =
            this.peerConnections.get(remoteSocketId);

        if (!peerConnection || !peerConnection.remoteDescription) {
            return;
        }

        for (const candidate of candidates) {

            try {

                await peerConnection.addIceCandidate(
                    new RTCIceCandidate(candidate)
                );

            } catch (error) {

                console.error("Error processing pending ICE candidate:", error);

            }
        }

        this.pendingCandidates.delete(remoteSocketId);
    }

    // Close one participant connection
    closePeerConnection(remoteSocketId) {

        const peerConnection =
            this.peerConnections.get(remoteSocketId);

        if (peerConnection) {

            peerConnection.ontrack = null;
            peerConnection.onicecandidate = null;
            peerConnection.onconnectionstatechange = null;

            peerConnection.close();

            this.peerConnections.delete(remoteSocketId);
        }

        this.pendingCandidates.delete(remoteSocketId);
        this.participantNames.delete(remoteSocketId);

        this.onRemoteStream(remoteSocketId, null, null);
    }

    // Cleanup all connections
    cleanup() {

        this.peerConnections.forEach(connection => {

            connection.ontrack = null;
            connection.onicecandidate = null;
            connection.onconnectionstatechange = null;

            connection.close();

        });

        this.peerConnections.clear();
        this.pendingCandidates.clear();
        this.participantNames.clear();
    }
}

export default WebRTCManager;
