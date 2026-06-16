const { getDb, saveDb, queryAll, queryOne, hashPassword } = require('../database');

function authMiddleware(req, res, next) {
    const token = req.headers['authorization'];
    if (!token) {
        return res.status(401).json({ error: '未登录' });
    }

    const row = queryOne('SELECT user_id, username, role, expires_at FROM sessions WHERE token = ?', [token]);
    if (!row) {
        return res.status(401).json({ error: '会话已失效' });
    }

    const expiresAt = new Date(row.expires_at);
    if (expiresAt < new Date()) {
        const db = getDb();
        db.run('DELETE FROM sessions WHERE token = ?', [token]);
        saveDb();
        return res.status(401).json({ error: '会话已过期' });
    }

    req.user = {
        id: row.user_id,
        username: row.username,
        role: row.role
    };
    next();
}

function adminOnly(req, res, next) {
    if (req.user.role !== 'admin') {
        return res.status(403).json({ error: '权限不足' });
    }
    next();
}

module.exports = { authMiddleware, adminOnly };
