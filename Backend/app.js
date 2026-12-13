import "dotenv/config"

import express from "express";
import CORS from "cors";
import connectDB from "./config/db.js";
import http from "http";
import { Server } from "socket.io";
import crypto from "crypto";    

import { login, signup } from "./controllers/authControllers.js";
import Meeting from "./models/Meeting_schema.js";
import User from "./models/Schema.js";
import authenticateUser from "./middleware/authMiddleware.js";


const app = express();
const port = 3000;

const server = http.createServer(app);

const frontendOrigin = process.env.CLIENT_URL || "http://localhost:5173"

const io = new Server(server, {
    cors: {
        origin: frontendOrigin,
        methods: ["GET", "POST"]
    }
});


// Database connection
connectDB;

app.use(CORS());
app.use(express.json());


// Routes
app.get("/", (req, res) => {
    res.send("Hello World!");
});

app.post("/api/login", login);
app.post("/api/signup", signup);


app.post("/api/meeting", async (req, res) => {

    try {

        const { username } = req.body;

        const MeetingID = crypto.randomBytes(4).toString("hex");

        const data = await User.findOne({ username });

        if (!data) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        const meeting = new Meeting({
            user_id: data._id,
            meetingCode: MeetingID
        });

        await meeting.save();

        res.json({
            meetingID: MeetingID
        });

    } catch (error) {

        res.status(500).json({
            error: error.message
        });

    }

});


app.post("/api/Join_meeting", async (req, res) => {

    const { meetingCode } = req.body;

    try {

        const data = await Meeting.findOne({ meetingCode });

        if (!data) {
            return res.json({ status: "not exists" });
        }

        return res.json({ status: "exists" });

    } catch (error) {

        res.status(500).json({
            error: error.message
        });

    }

});


// ======================================
// SOCKET.IO CONNECTION
// ======================================

io.on("connection", (socket) => {

    console.log("User connected:", socket.id);


    // ----------------------------------
    // JOIN MEETING
    // ----------------------------------
socket.on("join_meeting", ({ meetingCode, username }) => {

    // Save participant information
    socket.data.username = username;
    socket.data.meetingCode = meetingCode;

    // Get participants already in the room
    const room = io.sockets.adapter.rooms.get(meetingCode);

    const existingPeers = room
        ? Array.from(room).map(socketId => ({
            socketId,
            username: io.sockets.sockets.get(socketId)?.data.username
        }))
        : [];

    // Join the room
    socket.join(meetingCode);

    console.log(`${username} joined the meeting`);

    // Send existing participants to the new user
    socket.emit("existing_peers", existingPeers);

    // Notify existing participants about the new user
    socket.to(meetingCode).emit("user_joined", {
        socketId: socket.id,
        username
    });

});


    // ----------------------------------
    // SEND CHAT MESSAGE
    // ----------------------------------

    socket.on("send_message", (data) => {

        const { meetingCode } = data;

        if (socket.data.meetingCode !== meetingCode) return;

        io.to(meetingCode).emit("receive_message", data);

    });


    // ----------------------------------
    // WEBRTC OFFER
    // ----------------------------------

    socket.on("webrtc_offer", ({ to, offer }) => {

        const meetingCode = socket.data.meetingCode;

        if (!meetingCode) return;

        const targetSocket = io.sockets.sockets.get(to);

        if (!targetSocket ||
            targetSocket.data.meetingCode !== meetingCode) {
            return;
        }

        io.to(to).emit("webrtc_offer", {
            from: socket.id,
            offer
        });

    });


    // ----------------------------------
    // WEBRTC ANSWER
    // ----------------------------------

    socket.on("webrtc_answer", ({ to, answer }) => {

        const meetingCode = socket.data.meetingCode;

        if (!meetingCode) return;

        const targetSocket = io.sockets.sockets.get(to);

        if (!targetSocket ||
            targetSocket.data.meetingCode !== meetingCode) {
            return;
        }

        io.to(to).emit("webrtc_answer", {
            from: socket.id,
            answer
        });

    });


    // ----------------------------------
    // WEBRTC ICE CANDIDATE
    // ----------------------------------

    socket.on("webrtc_ice_candidate", ({ to, candidate }) => {

        const meetingCode = socket.data.meetingCode;

        if (!meetingCode) return;

        const targetSocket = io.sockets.sockets.get(to);

        if (!targetSocket ||
            targetSocket.data.meetingCode !== meetingCode) {
            return;
        }

        io.to(to).emit("webrtc_ice_candidate", {
            from: socket.id,
            candidate
        });

    });


    // ----------------------------------
    // LEAVE MEETING
    // ----------------------------------

    const leaveMeeting = () => {

        const meetingCode = socket.data.meetingCode;

        if (!meetingCode) return;

        const username = socket.data.username;

        console.log(username, "left the meeting:", meetingCode);

        // Notify other participants
        socket.to(meetingCode).emit("user_left", {
            username,
            socketId: socket.id
        });

        // Leave room
        socket.leave(meetingCode);

        // Clear stored meeting information
        socket.data.meetingCode = null;
        socket.data.username = null;

    };


    socket.on("leave_meeting", leaveMeeting);

    // Handle browser close / disconnect
    socket.on("disconnect", () => {

        leaveMeeting();

        console.log("User disconnected:", socket.id);

    });

});


// ======================================
// START SERVER
// ======================================

const startServer = async () => {
    try {
        await connectDB();

        server.listen(port, "0.0.0.0", () => {
            console.log(`Server running on port ${port}`);
        });

    } catch (error) {
        console.log("Server startup failed:", error.message);
        process.exit(1);
    }
};

startServer();