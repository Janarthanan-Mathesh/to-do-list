// server.js
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const cron = require("node-cron");
const twilio = require("twilio");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/taskdb';

// Connect to MongoDB
mongoose.connect(MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
}).then(() => {
  console.log('✅ Connected to MongoDB');
}).catch(err => {
  console.error('❌ MongoDB connection error:', err.message);
});

// Task Schema & Model
const taskSchema = new mongoose.Schema({
  title: String,
  startTime: { type: Date },
  endTime: { type: Date },
  status: { type: String, enum: ["pending", "in-progress", "completed", "not-completed"], default: "pending" },
  createdAt: { type: Date, default: Date.now }
});
const Task = mongoose.model('Task', taskSchema);

// ---------------- Routes ----------------

// Get all tasks
app.get('/tasks', async (req, res) => {
  try {
    const tasks = await Task.find().sort({ createdAt: -1 });
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create task
app.post('/tasks', async (req, res) => {
  try {
    const { title, dueDate } = req.body;
    const task = new Task({ title, dueDate });
    await task.save();
    res.json(task);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Update task
app.put('/tasks/:id', async (req, res) => {
  try {
    const task = await Task.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    res.json(task);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Delete task
app.delete('/tasks/:id', async (req, res) => {
  try {
    await Task.findByIdAndDelete(req.params.id);
    res.json({ message: 'Task deleted' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Health check
app.get('/', (req, res) => res.send('✅ API is running'));

app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));

// ---------------- Cron Job for Reminders ----------------

// Twilio setup
const accountSid = process.env.TWILIO_SID; 
const authToken = process.env.TWILIO_AUTH; 
const client = twilio(accountSid, authToken);

// Runs every minute to check reminders

cron.schedule("* * * * *", async () => {
  const now = new Date();

  // Mark overdue tasks as not-completed
  await Task.updateMany(
    { endTime: { $lt: now }, status: { $in: ["pending", "in-progress"] } },
    { status: "not-completed" }
  );

  // Mark tasks between start & end as in-progress
  await Task.updateMany(
    { startTime: { $lte: now }, endTime: { $gte: now }, status: "pending" },
    { status: "in-progress" }
  );
});
