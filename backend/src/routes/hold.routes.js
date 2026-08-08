import express from "express";
import { createHold } from "../controllers/hold.controller.js";

const router = express.Router();

router.post("/holds", createHold);

export default router;