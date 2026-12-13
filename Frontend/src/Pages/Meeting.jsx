import { useParams, useNavigate } from "react-router-dom";
import "../CSS/meeting.css";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faVideo,
    faMicrophoneLines,
    faWindowRestore,
    faMessage,
    faSquarePhone,
    faX,
    faMicrophoneLinesSlash,
    faVideoSlash
} from "@fortawesome/free-solid-svg-icons";

import { useState, useEffect, useRef } from "react";
import socket from "../socket";
import Toast from "../Components/Toast";
import useWebRTC from "../webRtc/UseWebRtc";



const RemoteVideo = ({ stream, username }) => {

    const videoRef = useRef(null);

    useEffect(() => {

        if (videoRef.current) {
            videoRef.current.srcObject = stream;
        }

    }, [stream]);

    return (
        <div className="video-participant">

            <video
                ref={videoRef}
                autoPlay
                playsInline
            />

            <p>{username}</p>

        </div>
    );
};



function Meeting() {

    const { meetingCode } = useParams();
    const username = localStorage.getItem("username");
    const navigate = useNavigate();

    const API_URL = import.meta.env.VITE_API_URL;


    // WebRTC hook
    const {
        localStream,
        remoteStreams
    } = useWebRTC(socket, meetingCode, username);


    // Existing React states
    const [state, setState] = useState(false);
    const [messages, setMessages] = useState([]);
    const [inputMessage, setInputMessage] = useState("");

    const [showToast, setshowToast] = useState(false);
    const [toastUsername, setToastUsername] = useState("");
    const [toastMessage, setToastMessage] = useState("");

    const [Mic, setMic] = useState(true);
    const [Camera, setCamera] = useState(true);


    // Chat message data
    const data = {
        username: username,
        message: inputMessage
    };


    // Handle chat and user joined events
    useEffect(() => {

        const handleUserJoined = ({ username }) => {

            setToastUsername(username);
            setToastMessage("joined meeting");
            setshowToast(true);

            setTimeout(() => {
                setshowToast(false);
            }, 2000);

        };


        const handleReceiveMessage = (data) => {

            setMessages((messages) => {
                return [...messages, data];
            });

        };


        socket.on("user_joined", handleUserJoined);
        socket.on("receive_message", handleReceiveMessage);


        return () => {

            socket.off("receive_message", handleReceiveMessage);
            socket.off("user_joined", handleUserJoined);

        };

    }, []);


    // Handle user left event
    useEffect(() => {

        const handleUserLeft = ({ username }) => {

            console.log(username, "left the meeting");

            setToastUsername(username);
            setToastMessage("left meeting");
            setshowToast(true);

            setTimeout(() => {
                setshowToast(false);
            }, 2000);

        };


        socket.on("user_left", handleUserLeft);


        return () => {

            socket.off("user_left", handleUserLeft);

        };

    }, []);


    // Send chat message
    const handleMessage = () => {

        if (!inputMessage.trim()) return;

        socket.emit("send_message", {
            ...data,
            meetingCode
        });

        setInputMessage("");

    };


    // Open chat
    const handlechat = () => {

        setState(!state);

    };


    // Close chat
    const handleclose = () => {

        setState(false);

    };


    // Leave meeting
    const LeaveRoom = () => {

        socket.emit("leave_meeting", {
            username,
            meetingCode
        });

        navigate("/dashboard");

    };


    // Toggle microphone
    const handleMic = () => {

        if (!localStream) return;

        const audioTrack = localStream.getAudioTracks()[0];

        if (!audioTrack) return;

        audioTrack.enabled = !audioTrack.enabled;

        setMic(audioTrack.enabled);

    };


    // Toggle camera
    const handleCamera = () => {

        if (!localStream) return;

        const videoTrack = localStream.getVideoTracks()[0];

        if (!videoTrack) return;

        videoTrack.enabled = !videoTrack.enabled;

        setCamera(videoTrack.enabled);

    };


    return (

        <div className="meeting_container">

            <div className="meeting_main">

                <div className="meeting_details">

                    <h1>Meeting Room</h1>

                    <p>Meeting ID: {meetingCode}</p>

                </div>


                {showToast && (
                    <Toast
                        username={toastUsername}
                        message={toastMessage}
                    />
                )}



{/* Video section */}
<div className="video">

    {/* Local video */}
    <div id="video1">

        <video
            autoPlay
            playsInline
            muted
            ref={(video) => {
                if (video && localStream) {
                    video.srcObject = localStream;
                }
            }}
        />

        <p>You</p>

    </div>

    {/* Remote participant videos */}
    {Object.entries(remoteStreams).map(([socketId, participant]) => (

        <RemoteVideo
            key={socketId}
            stream={participant.stream}
            username={participant.username}
        />

    ))}

</div>



                {/* Meeting controls */}
                <div className="buttons">

                    {Mic ? (

                        <FontAwesomeIcon
                            id="mic"
                            onClick={handleMic}
                            icon={faMicrophoneLines}
                        />

                    ) : (

                        <FontAwesomeIcon
                            id="mic"
                            onClick={handleMic}
                            icon={faMicrophoneLinesSlash}
                        />

                    )}


                    {Camera ? (

                        <FontAwesomeIcon
                            id="video"
                            onClick={handleCamera}
                            icon={faVideo}
                        />

                    ) : (

                        <FontAwesomeIcon
                            id="video"
                            onClick={handleCamera}
                            icon={faVideoSlash}
                        />

                    )}


                    <FontAwesomeIcon
                        id="screen-share"
                        icon={faWindowRestore}
                    />


                    <FontAwesomeIcon
                        onClick={handlechat}
                        id="chat"
                        icon={faMessage}
                    />


                    <FontAwesomeIcon
                        onClick={LeaveRoom}
                        id="end"
                        icon={faSquarePhone}
                    />

                </div>

            </div>


            {/* Chat panel */}
            {state && (

                <div className="chat_panel">

                    <h1>Chat</h1>

                    <FontAwesomeIcon
                        onClick={handleclose}
                        className="close_icon"
                        icon={faX}
                    />


                    <div className="chat_message">

                        {messages.length > 0 && (

                            messages.map((data, index) => (

                                <div
                                    className={
                                        data.username === username
                                            ? "message_sent"
                                            : "message_received"
                                    }
                                    key={index}
                                >

                                    <span>{data.username}</span>

                                    <p id="message">
                                        {data.message}
                                    </p>

                                </div>

                            ))

                        )}

                    </div>


                    <div className="chat_input">

                        <input
                            value={inputMessage}
                            onChange={(e) => setInputMessage(e.target.value)}
                            placeholder="type message"
                            type="text"
                        />

                        <button onClick={handleMessage}>
                            send
                        </button>

                    </div>

                </div>

            )}

        </div>

    );

}

export default Meeting;
