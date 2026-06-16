const express = require('express');
const router = express.Router();
const { getDb, saveDb, queryAll, queryOne, hashPassword } = require('../database');
const crypto = require('crypto');

const SESSION_HOURS = 8;

router.post('/login', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: '请输入用户名和密码' });
    }

    const row = queryOne('SELECT id, username, role, password FROM users WHERE username = ?', [username]);
    if (!row) {
        return res.status(401).json({ error: '用户名或密码错误' });
    }

    if (row.password !== hashPassword(password)) {
        return res.status(401).json({ error: '用户名或密码错误' });
    }

    const db = getDb();
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600000).toISOString();

    db.run('INSERT INTO sessions (token, user_id, username, role, expires_at) VALUES (?, ?, ?, ?, ?)',
        [token, row.id, row.username, row.role, expiresAt]);

    db.run("DELETE FROM sessions WHERE expires_at < datetime('now')");
    saveDb();

    res.json({
        token,
        user: { id: row.id, username: row.username, role: row.role }
    });
});

router.post('/logout', (req, res) => {
    const token = req.headers['authorization'];
    if (token) {
        const db = getDb();
        db.run('DELETE FROM sessions WHERE token = ?', [token]);
        saveDb();
    }
    res.json({ message: '已登出' });
});

router.get('/check', (req, res) => {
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

    res.json({ user: { id: row.user_id, username: row.username, role: row.role } });
});

module.exports = router;
