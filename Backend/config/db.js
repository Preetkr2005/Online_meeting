import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config({
    path: new URL("../.env", import.meta.url)
});

const ATLAS_URL = process.env.ATLASDB_URL;

const connectDB = async () => {
    try {
        console.log("Connecting to MongoDB Atlas...");

        await mongoose.connect(ATLAS_URL);

        console.log("MongoDB Atlas connected successfully!");

    } catch (error) {
        console.log("Database connection failed:", error.message);
        throw error;
    }
};

export default connectDB;