const express = require('express');
const path = require('path');
const { initDatabase } = require('./database');

const authRoutes = require('./routes/auth');
const paramsRoutes = require('./routes/params');
const paramsBatchRoutes = require('./routes/paramsBatch');
const controlRoutes = require('./routes/control');
const recordsRoutes = require('./routes/records');
const deviceRoutes = require('./routes/device');
const usersRoutes = require('./routes/users');
const alarmsRoutes = require('./routes/alarms');
const maintenanceRoutes = require('./routes/maintenance');
const statisticsRoutes = require('./routes/statistics');
const settingsRoutes = require('./routes/settings');
const calibrationRoutes = require('./routes/calibration');
const logsRoutes = require('./routes/logs');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api/auth', authRoutes);
app.use('/api/params', paramsRoutes);
app.use('/api/params-batch', paramsBatchRoutes);
app.use('/api/control', controlRoutes);
app.use('/api/records', recordsRoutes);
app.use('/api/device', deviceRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/alarms', alarmsRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/statistics', statisticsRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/calibration', calibrationRoutes);
app.use('/api/logs', logsRoutes);

app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

initDatabase().then(() => {
    app.listen(PORT, () => {
        console.log(`系统已启动: http://localhost:${PORT}`);
    });
}).catch(err => {
    console.error('数据库初始化失败:', err);
    process.exit(1);
});
