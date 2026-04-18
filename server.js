const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(cookieParser());
app.use(express.static('public'));

// MongoDB Connection (supports MONGO_URI or MONGODB_URI from .env)
const MONGO_URI =
  process.env.MONGO_URI ||
  process.env.MONGODB_URI ||
  'mongodb://localhost:27017/helplytics';
mongoose.connect(MONGO_URI)
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

// Routes
app.use('/api/auth', require('./server/routes/auth'));
app.use('/api/requests', require('./server/routes/requests'));
app.use('/api/users', require('./server/routes/users'));
app.use('/api/messages', require('./server/routes/messages'));
app.use('/api/notifications', require('./server/routes/notifications'));
app.use('/api/ai', require('./server/routes/ai'));

// Serve pages
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/auth', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'auth.html')));
app.get('/onboarding', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'onboarding.html')));
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'dashboard.html')));
app.get('/explore', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'explore.html')));
app.get('/create-request', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'create-request.html')));
app.get('/request/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'request-detail.html')));
app.get('/messages', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'messages.html')));
app.get('/leaderboard', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'leaderboard.html')));
app.get('/ai-center', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'ai-center.html')));
app.get('/notifications', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'notifications.html')));
app.get('/profile', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'profile.html')));
app.get('/profile/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'profile.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pages', 'admin.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
