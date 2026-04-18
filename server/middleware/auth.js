const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'helplytics-secret-key-2026';

function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1] || req.cookies?.token;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const id = decoded.id || decoded.userId;
    if (!id) return res.status(401).json({ error: 'Invalid token' });
    req.user = { id: String(id) };
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

module.exports = { authMiddleware, JWT_SECRET };
