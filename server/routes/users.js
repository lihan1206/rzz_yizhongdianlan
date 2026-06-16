const express = require('express');
const router = express.Router();
const { getDb, saveDb, queryAll, queryOne, hashPassword, getLastInsertId } = require('../database');
const { authMiddleware, adminOnly } = require('../middleware/auth');

router.use(authMiddleware);

router.get('/', adminOnly, (req, res) => {
    const rows = queryAll('SELECT id, username, role, created_at FROM users ORDER BY id');
    res.json(rows);
});

router.post('/', adminOnly, (req, res) => {
    const { username, password, role } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: '请填写用户名和密码' });
    }

    const existRow = queryOne('SELECT id FROM users WHERE username = ?', [username]);
    if (existRow) {
        return res.status(409).json({ error: '用户名已存在' });
    }

    const db = getDb();
    db.run('INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
        [username, hashPassword(password), role || 'operator']);
    saveDb();

    const id = getLastInsertId('users');
    res.json({ id, message: '用户创建成功' });
});

router.put('/:id/password', (req, res) => {
    const { oldPassword, newPassword } = req.body;
    if (!newPassword) {
        return res.status(400).json({ error: '请输入新密码' });
    }

    const userId = parseInt(req.params.id);

    if (req.user.role !== 'admin' && req.user.id !== userId) {
        return res.status(403).json({ error: '只能修改自己的密码' });
    }

    if (req.user.role !== 'admin' || req.user.id === userId) {
        if (!oldPassword) {
            return res.status(400).json({ error: '请输入原密码' });
        }
        const row = queryOne('SELECT password FROM users WHERE id = ?', [userId]);
        if (!row || row.password !== hashPassword(oldPassword)) {
            return res.status(401).json({ error: '原密码错误' });
        }
    }

    const db = getDb();
    db.run('UPDATE users SET password = ? WHERE id = ?', [hashPassword(newPassword), userId]);
    saveDb();
    res.json({ message: '密码修改成功' });
});

router.delete('/:id', adminOnly, (req, res) => {
    const row = queryOne('SELECT role FROM users WHERE id = ?', [req.params.id]);
    if (row && row.role === 'admin') {
        return res.status(403).json({ error: '不能删除管理员账户' });
    }

    const db = getDb();
    db.run('DELETE FROM users WHERE id = ?', [req.params.id]);
    saveDb();
    res.json({ message: '用户已删除' });
});

module.exports = router;
