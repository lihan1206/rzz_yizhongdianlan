const { createApp, ref, reactive, computed, onMounted, onUnmounted, watch, nextTick } = Vue;

const utils = {
    validateLength(v) {
        if (v === null || v === undefined || v === '') return '剥线长度不能为空';
        const n = parseFloat(v);
        if (isNaN(n)) return '剥线长度必须是数字';
        if (n < 1) return '剥线长度不能小于1mm';
        if (n > 500) return '剥线长度不能超过500mm';
        return null;
    },
    validateSpeed(v) {
        if (!v) return '请选择剥线速度';
        const valid = ['low', 'medium', 'high'];
        if (!valid.includes(v)) return '剥线速度选择无效';
        return null;
    },
    validateMode(v) {
        if (!v) return '请选择剥线模式';
        const valid = ['single', 'double'];
        if (!valid.includes(v)) return '剥线模式选择无效';
        return null;
    },
    validateUsername(v) {
        if (!v) return '用户名不能为空';
        if (v.length < 3) return '用户名至少3个字符';
        if (v.length > 20) return '用户名不能超过20个字符';
        if (!/^[a-zA-Z0-9_]+$/.test(v)) return '用户名只能包含字母、数字和下划线';
        return null;
    },
    validatePassword(v) {
        if (!v) return '密码不能为空';
        if (v.length < 6) return '密码至少6个字符';
        if (v.length > 20) return '密码不能超过20个字符';
        return null;
    },
    formatDate(dateStr) {
        if (!dateStr) return '';
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return dateStr;
        return d.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    },
    formatDateOnly(dateStr) {
        if (!dateStr) return '';
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return dateStr;
        return d.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
    },
    formatNumber(v, decimals = 0) {
        if (v === null || v === undefined || v === '') return '0';
        const n = parseFloat(v);
        if (isNaN(n)) return '0';
        return n.toFixed(decimals);
    },
    parseBoolean(v) {
        if (typeof v === 'boolean') return v;
        if (typeof v === 'string') return v === 'true' || v === '1' || v === 'yes';
        return Boolean(v);
    },
    debounce(fn, delay) {
        let timer = null;
        return function (...args) {
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => fn.apply(this, args), delay);
        };
    },
    throttle(fn, delay) {
        let last = 0;
        return function (...args) {
            const now = Date.now();
            if (now - last >= delay) {
                last = now;
                fn.apply(this, args);
            }
        };
    }
};

const api = {
    async request(url, options = {}) {
        const token = localStorage.getItem('token');
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = token;
        try {
            const res = await fetch(url, { ...options, headers: { ...headers, ...options.headers } });
            if (res.status === 401) {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                if (!url.includes('/api/auth/')) window.location.reload();
                throw new Error('\u4f1a\u8bdd\u5df2\u5931\u6548');
            }
            if (url.includes('/export')) return res;
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || '\u8bf7\u6c42\u5931\u8d25');
            return data;
        } catch (e) { throw e; }
    },
    get: (url) => api.request(url),
    post: (url, body) => api.request(url, { method: 'POST', body: JSON.stringify(body) }),
    put: (url, body) => api.request(url, { method: 'PUT', body: JSON.stringify(body) }),
    del: (url) => api.request(url, { method: 'DELETE' }),
    async download(url, filename) {
        try {
            const res = await fetch(url, {
                method: 'GET',
                headers: { 'Authorization': localStorage.getItem('token') || '' }
            });
            if (!res.ok) throw new Error('下载失败');
            const blob = await res.blob();
            const url2 = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url2;
            a.download = filename || 'download';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url2);
        } catch (e) { throw e; }
    },
    async upload(url, formData, onProgress) {
        return new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('POST', url);
            const token = localStorage.getItem('token');
            if (token) xhr.setRequestHeader('Authorization', token);
            xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                    try { resolve(JSON.parse(xhr.responseText)); } catch { resolve(xhr.responseText); }
                } else { reject(new Error('上传失败')); }
            };
            xhr.onerror = () => reject(new Error('网络错误'));
            if (onProgress && xhr.upload) {
                xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
            }
            xhr.send(formData);
        });
    }
};

const SPEED_MAP = { low: '\u4f4e\u901f', medium: '\u4e2d\u901f', high: '\u9ad8\u901f' };
const MODE_MAP = { single: '\u5355\u5c42', double: '\u53cc\u5c42' };
const RESULT_MAP = { success: '\u6210\u529f', failed: '\u5931\u8d25', interrupted: '\u4e2d\u65ad' };
const STATE_MAP = { idle: '\u7a7a\u95f2', running: '\u8fd0\u884c\u4e2d', fault: '\u6545\u969c' };
const LEVEL_MAP = { critical: '\u4e25\u91cd', warning: '\u8b66\u544a', info: '\u901a\u77e5' };
const MAINTAIN_TYPE_MAP = { daily: '\u65e5\u5e38\u7ef4\u62a4', weekly: '\u5468\u5e38\u7ef4\u62a4', monthly: '\u6708\u5ea6\u7ef4\u62a4', repair: '\u7ef4\u4fee', calibration: '\u6821\u51c6' };
const SPEED_OPTS = [
    { value: 'low', label: '\u4f4e\u901f (50mm/s)' },
    { value: 'medium', label: '\u4e2d\u901f (100mm/s)' },
    { value: 'high', label: '\u9ad8\u901f (150mm/s)' }
];
const MODE_OPTS = [
    { value: 'single', label: '\u5355\u5c42\u5265\u7ebf' },
    { value: 'double', label: '\u53cc\u5c42\u5265\u7ebf' }
];
const CABLE_SPECS = [
    'BV 1.5', 'BV 2.5', 'BV 4', 'BV 6', 'BV 10',
    'BVR 1.5', 'BVR 2.5', 'BVR 4', 'BVR 6',
    'RVV 2x1.0', 'RVV 3x1.0', 'RVV 2x1.5', 'RVV 3x1.5',
    'RVVP 2x0.5', 'RVVP 2x1.0', 'YJV 3x4', 'YJV 3x6'
];
const LEVEL_OPTS = [
    { value: 'critical', label: '\u4e25\u91cd', color: 'critical' },
    { value: 'warning', label: '\u8b66\u544a', color: 'warning' },
    { value: 'info', label: '\u901a\u77e5', color: 'info' }
];
const MAINTAIN_TYPE_OPTS = [
    { value: 'daily', label: '\u65e5\u5e38\u7ef4\u62a4' },
    { value: 'weekly', label: '\u5468\u5e38\u7ef4\u62a4' },
    { value: 'monthly', label: '\u6708\u5ea6\u7ef4\u62a4' },
    { value: 'repair', label: '\u7ef4\u4fee' },
    { value: 'calibration', label: '\u6821\u51c6' }
];

const app = createApp({
    setup() {
        const currentPage = ref('dashboard');
        const user = ref(JSON.parse(localStorage.getItem('user') || 'null'));
        const toast = ref(null);
        const confirmModal = ref(null);
        const loading = ref(true);
        let toastTimer = null;

        onMounted(async () => {
            if (user.value) {
                try {
                    const data = await api.get('/api/auth/check');
                    user.value = data.user;
                    localStorage.setItem('user', JSON.stringify(data.user));
                } catch (e) {
                    user.value = null;
                    localStorage.removeItem('token');
                    localStorage.removeItem('user');
                }
            }
            loading.value = false;
        });

        function showToast(msg, type = 'success') {
            toast.value = { msg, type };
            if (toastTimer) clearTimeout(toastTimer);
            toastTimer = setTimeout(() => { toast.value = null; }, 3000);
        }

        function showConfirm(content, onConfirm) {
            confirmModal.value = { content, onConfirm, visible: true };
        }

        function closeConfirm() { confirmModal.value = null; }

        function handleConfirm() {
            if (confirmModal.value && confirmModal.value.onConfirm) confirmModal.value.onConfirm();
            closeConfirm();
        }

        async function logout() {
            try { await api.post('/api/auth/logout'); } catch (e) { }
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.reload();
        }

        function navigate(page) { currentPage.value = page; }

        return { currentPage, user, toast, confirmModal, loading, showToast, showConfirm, closeConfirm, handleConfirm, logout, navigate };
    }
});

app.component('icon-dashboard', { template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>` });
app.component('icon-params', { template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>` });
app.component('icon-control', { template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>` });
app.component('icon-records', { template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>` });
app.component('icon-device', { template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>` });
app.component('icon-users', { template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>` });
app.component('icon-logout', { template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>` });
app.component('icon-cable', { template: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M6 24h10l4-8h8l4 8h10" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="24" r="3" fill="currentColor"/><circle cx="42" cy="24" r="3" fill="currentColor"/><path d="M20 16v-4M28 16v-4M18 12h12" stroke-linecap="round"/></svg>` });
app.component('icon-statistics', { template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg>` });
app.component('icon-alarm', { template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>` });
app.component('icon-maintenance', { template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>` });
app.component('icon-settings', { template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>` });
app.component('icon-log', { template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>` });

app.component('login-page', {
    setup() {
        const username = ref('');
        const password = ref('');
        const loading = ref(false);
        const error = ref('');

        async function handleLogin() {
            if (!username.value || !password.value) { error.value = '\u8bf7\u8f93\u5165\u7528\u6237\u540d\u548c\u5bc6\u7801'; return; }
            loading.value = true;
            error.value = '';
            try {
                const data = await api.post('/api/auth/login', { username: username.value, password: password.value });
                localStorage.setItem('token', data.token);
                localStorage.setItem('user', JSON.stringify(data.user));
                window.location.reload();
            } catch (e) { error.value = e.message; } finally { loading.value = false; }
        }

        return { username, password, loading, error, handleLogin };
    },
    template: `
    <div class="login-page">
        <div class="login-box">
            <div class="login-title">
                <icon-cable style="width:44px;height:44px;color:var(--accent)" />
                \u4e00\u79cd\u7535\u7f06\u5265\u7ebf\u88c5\u7f6e\u63a7\u5236\u7cfb\u7edf
            </div>
            <div v-if="error" style="color:var(--danger);font-size:12px;margin-bottom:12px;padding:6px 8px;background:var(--danger-dim);border:1px solid rgba(229,57,53,0.3)">{{ error }}</div>
            <div class="form-group">
                <label>\u7528\u6237\u540d</label>
                <input v-model="username" @keyup.enter="handleLogin" placeholder="\u8bf7\u8f93\u5165\u7528\u6237\u540d" />
            </div>
            <div class="form-group">
                <label>\u5bc6\u7801</label>
                <input v-model="password" @keyup.enter="handleLogin" type="password" placeholder="\u8bf7\u8f93\u5165\u5bc6\u7801" />
            </div>
            <button class="btn btn-primary" @click="handleLogin" :disabled="loading">
                {{ loading ? '\u767b\u5f55\u4e2d...' : '\u767b \u5f55' }}
            </button>
        </div>
    </div>
    `
});

app.component('dashboard-page', {
    setup() {
        const stats = ref({ todayCount: 0, todayLength: 0, totalCount: 0, totalLength: 0 });
        const deviceStatus = ref({ online: false, work_state: 'idle', current_task: '', updated_at: '' });
        const recentRecords = ref([]);
        let timer = null;

        async function loadStats() { try { stats.value = await api.get('/api/device/stats'); } catch (e) { } }
        async function loadDeviceStatus() { try { deviceStatus.value = await api.get('/api/device/status'); } catch (e) { } }
        async function loadRecentRecords() { try { const d = await api.get('/api/records?page=1&pageSize=5'); recentRecords.value = d.records; } catch (e) { } }

        function stateClass(s) { return s === 'running' ? 'running' : s === 'idle' ? 'idle' : 'offline'; }

        onMounted(() => { loadStats(); loadDeviceStatus(); loadRecentRecords(); timer = setInterval(() => { loadDeviceStatus(); loadStats(); }, 5000); });
        onUnmounted(() => { if (timer) clearInterval(timer); });

        return { stats, deviceStatus, recentRecords, stateClass, SPEED_MAP, RESULT_MAP, STATE_MAP };
    },
    template: `
    <div>
        <div class="page-header">
            <h1>\u7cfb\u7edf\u6982\u89c8</h1>
            <div style="display:flex;gap:8px">
                <span class="status-indicator" :class="deviceStatus.online ? 'online' : 'offline'"><span class="status-dot"></span>{{ deviceStatus.online ? '\u8bbe\u5907\u5728\u7ebf' : '\u8bbe\u5907\u79bb\u7ebf' }}</span>
                <span class="status-indicator" :class="stateClass(deviceStatus.work_state)"><span class="status-dot"></span>{{ STATE_MAP[deviceStatus.work_state] || deviceStatus.work_state }}</span>
            </div>
        </div>
        <div class="stat-cards">
            <div class="stat-card"><div class="label">\u4eca\u65e5\u64cd\u4f5c\u6b21\u6570</div><div class="value">{{ stats.todayCount }}<span class="unit">\u6b21</span></div></div>
            <div class="stat-card"><div class="label">\u4eca\u65e5\u5265\u7ebf\u957f\u5ea6</div><div class="value">{{ stats.todayLength }}<span class="unit">mm</span></div></div>
            <div class="stat-card"><div class="label">\u7d2f\u8ba1\u64cd\u4f5c\u6b21\u6570</div><div class="value">{{ stats.totalCount }}<span class="unit">\u6b21</span></div></div>
            <div class="stat-card"><div class="label">\u7d2f\u8ba1\u5265\u7ebf\u957f\u5ea6</div><div class="value">{{ stats.totalLength }}<span class="unit">mm</span></div></div>
        </div>
        <div class="card" v-if="deviceStatus.work_state === 'running'">
            <div class="card-title">\u5f53\u524d\u4efb\u52a1</div>
            <p style="font-size:14px;color:var(--info)">{{ deviceStatus.current_task || '\u65e0' }}</p>
        </div>
        <div class="card">
            <div class="card-title">\u6700\u8fd1\u64cd\u4f5c\u8bb0\u5f55</div>
            <div class="table-wrapper">
                <table v-if="recentRecords.length > 0">
                    <thead><tr><th>\u65f6\u95f4</th><th>\u64cd\u4f5c\u4eba\u5458</th><th>\u957f\u5ea6(mm)</th><th>\u901f\u5ea6</th><th>\u7ed3\u679c</th></tr></thead>
                    <tbody>
                        <tr v-for="r in recentRecords" :key="r.id">
                            <td>{{ r.created_at }}</td><td>{{ r.operator }}</td><td>{{ r.length }}</td>
                            <td>{{ SPEED_MAP[r.speed] || r.speed }}</td>
                            <td><span class="result-tag" :class="r.result">{{ RESULT_MAP[r.result] || r.result }}</span></td>
                        </tr>
                    </tbody>
                </table>
                <div v-else class="empty-state"><p>\u6682\u65e0\u64cd\u4f5c\u8bb0\u5f55</p></div>
            </div>
        </div>
    </div>
    `
});

app.component('params-page', {
    setup(props, { emit }) {
        const params = reactive({ length: 50, speed: 'medium', mode: 'single', cable_spec: '' });
        const presets = ref([]);
        const presetName = ref('');
        const saving = ref(false);

        async function loadPresets() { try { presets.value = await api.get('/api/params/presets'); } catch (e) { } }
        async function loadCurrent() { try { const d = await api.get('/api/params/current'); params.length = d.length; params.speed = d.speed; params.mode = d.mode; params.cable_spec = d.cable_spec; } catch (e) { } }

        function applyPreset(p) { params.length = p.length; params.speed = p.speed; params.mode = p.mode; params.cable_spec = p.cable_spec; emit('toast', '\u5df2\u52a0\u8f7d\u9884\u8bbe: ' + p.name, 'success'); }

        async function savePreset() {
            if (!presetName.value.trim()) { emit('toast', '\u8bf7\u8f93\u5165\u9884\u8bbe\u540d\u79f0', 'warning'); return; }
            saving.value = true;
            try { await api.post('/api/params/presets', { name: presetName.value, length: params.length, speed: params.speed, mode: params.mode, cable_spec: params.cable_spec }); presetName.value = ''; emit('toast', '\u9884\u8bbe\u4fdd\u5b58\u6210\u529f', 'success'); loadPresets(); } catch (e) { emit('toast', e.message, 'error'); } finally { saving.value = false; }
        }

        async function deletePreset(id) { try { await api.del('/api/params/presets/' + id); emit('toast', '\u9884\u8bbe\u5df2\u5220\u9664', 'success'); loadPresets(); } catch (e) { emit('toast', e.message, 'error'); } }

        onMounted(() => { loadPresets(); loadCurrent(); });

        return { params, presets, presetName, saving, SPEED_OPTS, MODE_OPTS, CABLE_SPECS, SPEED_MAP, MODE_MAP, applyPreset, savePreset, deletePreset };
    },
    template: `
    <div>
        <div class="page-header"><h1>\u53c2\u6570\u914d\u7f6e</h1></div>
        <div class="control-panel">
            <div class="card">
                <div class="card-title">\u5265\u7ebf\u53c2\u6570</div>
                <div class="param-grid">
                    <div class="form-group"><label>\u5265\u7ebf\u957f\u5ea6 (mm)</label><input v-model.number="params.length" type="number" min="1" max="500" step="0.1" /></div>
                    <div class="form-group"><label>\u5265\u7ebf\u901f\u5ea6</label><select v-model="params.speed"><option v-for="s in SPEED_OPTS" :key="s.value" :value="s.value">{{ s.label }}</option></select></div>
                    <div class="form-group"><label>\u5265\u7ebf\u6a21\u5f0f</label><select v-model="params.mode"><option v-for="m in MODE_OPTS" :key="m.value" :value="m.value">{{ m.label }}</option></select></div>
                    <div class="form-group"><label>\u7535\u7f06\u89c4\u683c</label><select v-model="params.cable_spec"><option value="">\u8bf7\u9009\u62e9</option><option v-for="s in CABLE_SPECS" :key="s" :value="s">{{ s }}</option></select></div>
                </div>
            </div>
            <div class="card">
                <div class="card-title">\u53c2\u6570\u9884\u8bbe</div>
                <div class="form-group"><label>\u9884\u8bbe\u540d\u79f0</label><div style="display:flex;gap:6px"><input v-model="presetName" placeholder="\u8f93\u5165\u9884\u8bbe\u540d\u79f0" style="flex:1" /><button class="btn btn-primary btn-sm" @click="savePreset" :disabled="saving" style="width:auto">\u4fdd\u5b58</button></div></div>
                <div class="preset-list">
                    <div v-if="presets.length === 0" class="empty-state" style="padding:20px"><p>\u6682\u65e0\u9884\u8bbe</p></div>
                    <div v-for="p in presets" :key="p.id" class="preset-item" @click="applyPreset(p)">
                        <div><div class="preset-name">{{ p.name }}</div><div class="preset-desc">{{ p.length }}mm / {{ SPEED_MAP[p.speed] }} / {{ MODE_MAP[p.mode] }}{{ p.cable_spec ? ' / ' + p.cable_spec : '' }}</div></div>
                        <div class="preset-actions" @click.stop><button class="btn btn-outline btn-sm" @click="deletePreset(p.id)">\u5220\u9664</button></div>
                    </div>
                </div>
            </div>
        </div>
    </div>
    `
});

app.component('control-page', {
    setup(props, { emit }) {
        const params = reactive({ length: 50, speed: 'medium', mode: 'single', cable_spec: '' });
        const deviceStatus = ref({ online: false, work_state: 'idle', current_task: '', updated_at: '' });
        const operating = ref(false);
        let timer = null;

        async function loadStatus() { try { deviceStatus.value = await api.get('/api/device/status'); } catch (e) { } }

        async function startStripping() {
            if (params.length < 1 || params.length > 500) { emit('toast', '\u5265\u7ebf\u957f\u5ea6\u5e94\u57281-500mm\u4e4b\u95f4', 'warning'); return; }
            operating.value = true;
            try { const d = await api.post('/api/control/start', { length: params.length, speed: params.speed, mode: params.mode, cable_spec: params.cable_spec }); emit('toast', d.message + '\uff0c\u9884\u8ba1\u8017\u65f6 ' + d.estimated_duration + '\u79d2', 'success'); loadStatus(); } catch (e) { emit('toast', e.message, 'error'); } finally { operating.value = false; }
        }

        function confirmStart() {
            const speedL = SPEED_OPTS.find(s => s.value === params.speed)?.label;
            const modeL = MODE_OPTS.find(m => m.value === params.mode)?.label;
            emit('confirm', `\u786e\u8ba4\u5f00\u59cb\u5265\u7ebf\u64cd\u4f5c\uff1f<br><br>\u957f\u5ea6: <strong>${params.length}mm</strong><br>\u901f\u5ea6: <strong>${speedL}</strong><br>\u6a21\u5f0f: <strong>${modeL}</strong>${params.cable_spec ? '<br>\u89c4\u683c: <strong>' + params.cable_spec + '</strong>' : ''}`, startStripping);
        }

        async function stopStripping() { try { const d = await api.post('/api/control/stop'); emit('toast', d.message, 'success'); loadStatus(); } catch (e) { emit('toast', e.message, 'error'); } }
        async function emergencyStop() { try { const d = await api.post('/api/control/emergency'); emit('toast', d.message, 'warning'); loadStatus(); } catch (e) { emit('toast', e.message, 'error'); } }

        function stateClass(s) { return s === 'running' ? 'running' : s === 'idle' ? 'idle' : 'offline'; }

        onMounted(() => { loadStatus(); timer = setInterval(loadStatus, 3000); });
        onUnmounted(() => { if (timer) clearInterval(timer); });

        return { params, deviceStatus, operating, SPEED_OPTS, MODE_OPTS, CABLE_SPECS, STATE_MAP, confirmStart, stopStripping, emergencyStop, stateClass };
    },
    template: `
    <div>
        <div class="page-header">
            <h1>\u63a7\u5236\u64cd\u4f5c</h1>
            <div style="display:flex;gap:8px">
                <span class="status-indicator" :class="deviceStatus.online ? 'online' : 'offline'"><span class="status-dot"></span>{{ deviceStatus.online ? '\u8bbe\u5907\u5728\u7ebf' : '\u8bbe\u5907\u79bb\u7ebf' }}</span>
                <span class="status-indicator" :class="stateClass(deviceStatus.work_state)"><span class="status-dot"></span>{{ STATE_MAP[deviceStatus.work_state] || deviceStatus.work_state }}</span>
            </div>
        </div>
        <div class="control-panel">
            <div class="card">
                <div class="card-title">\u5265\u7ebf\u53c2\u6570</div>
                <div class="param-grid">
                    <div class="form-group"><label>\u5265\u7ebf\u957f\u5ea6 (mm)</label><input v-model.number="params.length" type="number" min="1" max="500" step="0.1" :disabled="deviceStatus.work_state === 'running'" /></div>
                    <div class="form-group"><label>\u5265\u7ebf\u901f\u5ea6</label><select v-model="params.speed" :disabled="deviceStatus.work_state === 'running'"><option v-for="s in SPEED_OPTS" :key="s.value" :value="s.value">{{ s.label }}</option></select></div>
                    <div class="form-group"><label>\u5265\u7ebf\u6a21\u5f0f</label><select v-model="params.mode" :disabled="deviceStatus.work_state === 'running'"><option v-for="m in MODE_OPTS" :key="m.value" :value="m.value">{{ m.label }}</option></select></div>
                    <div class="form-group"><label>\u7535\u7f06\u89c4\u683c</label><select v-model="params.cable_spec" :disabled="deviceStatus.work_state === 'running'"><option value="">\u8bf7\u9009\u62e9</option><option v-for="s in CABLE_SPECS" :key="s" :value="s">{{ s }}</option></select></div>
                </div>
            </div>
            <div class="card">
                <div class="card-title">\u64cd\u4f5c\u63a7\u5236</div>
                <div class="control-actions">
                    <button class="btn btn-success btn-lg" @click="confirmStart" :disabled="deviceStatus.work_state === 'running' || !deviceStatus.online || operating"><icon-control style="width:18px;height:18px" />\u5f00\u59cb\u5265\u7ebf</button>
                    <button class="btn btn-warning btn-lg" @click="stopStripping" :disabled="deviceStatus.work_state !== 'running'">\u505c\u6b62\u5265\u7ebf</button>
                    <button class="btn btn-emergency btn-lg" @click="emergencyStop">\u7d27\u6025\u505c\u6b62</button>
                </div>
                <div v-if="deviceStatus.work_state === 'running'" class="running-banner">
                    <p>\u8bbe\u5907\u8fd0\u884c\u4e2d: {{ deviceStatus.current_task }}</p>
                </div>
            </div>
        </div>
    </div>
    `
});

app.component('records-page', {
    setup(props, { emit }) {
        const records = ref([]);
        const total = ref(0);
        const page = ref(1);
        const pageSize = ref(10);
        const totalPages = ref(0);
        const filter = reactive({ result: 'all', startDate: '', endDate: '' });

        async function loadRecords() {
            try {
                const p = new URLSearchParams({ page: page.value, pageSize: pageSize.value });
                if (filter.result !== 'all') p.set('result', filter.result);
                if (filter.startDate) p.set('startDate', filter.startDate);
                if (filter.endDate) p.set('endDate', filter.endDate);
                const d = await api.get('/api/records?' + p.toString());
                records.value = d.records; total.value = d.total; totalPages.value = d.totalPages;
            } catch (e) { emit('toast', e.message, 'error'); }
        }

        function applyFilter() { page.value = 1; loadRecords(); }
        function resetFilter() { filter.result = 'all'; filter.startDate = ''; filter.endDate = ''; page.value = 1; loadRecords(); }
        function prevPage() { if (page.value > 1) { page.value--; loadRecords(); } }
        function nextPage() { if (page.value < totalPages.value) { page.value++; loadRecords(); } }

        async function exportRecords() {
            try {
                const p = new URLSearchParams();
                if (filter.result !== 'all') p.set('result', filter.result);
                if (filter.startDate) p.set('startDate', filter.startDate);
                if (filter.endDate) p.set('endDate', filter.endDate);
                const res = await fetch('/api/records/export?' + p.toString(), { headers: { 'Authorization': localStorage.getItem('token') } });
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a'); a.href = url; a.download = 'task_records.csv'; a.click();
                URL.revokeObjectURL(url);
                emit('toast', '\u5bfc\u51fa\u6210\u529f', 'success');
            } catch (e) { emit('toast', '\u5bfc\u51fa\u5931\u8d25', 'error'); }
        }

        async function deleteRecord(id) {
            emit('confirm', '\u786e\u8ba4\u5220\u9664\u8be5\u6761\u8bb0\u5f55\uff1f', async () => {
                try { await api.del('/api/records/' + id); emit('toast', '\u8bb0\u5f55\u5df2\u5220\u9664', 'success'); loadRecords(); } catch (e) { emit('toast', e.message, 'error'); }
            });
        }

        onMounted(loadRecords);

        return { records, total, page, pageSize, totalPages, filter, applyFilter, resetFilter, prevPage, nextPage, exportRecords, deleteRecord, SPEED_MAP, MODE_MAP, RESULT_MAP };
    },
    template: `
    <div>
        <div class="page-header"><h1>\u4efb\u52a1\u8bb0\u5f55</h1><button class="btn btn-outline btn-sm" @click="exportRecords">\u5bfc\u51faCSV</button></div>
        <div class="card">
            <div class="filter-bar">
                <div class="form-group"><select v-model="filter.result" @change="applyFilter"><option value="all">\u5168\u90e8\u7ed3\u679c</option><option value="success">\u6210\u529f</option><option value="failed">\u5931\u8d25</option><option value="interrupted">\u4e2d\u65ad</option></select></div>
                <div class="form-group"><input v-model="filter.startDate" type="date" @change="applyFilter" /></div>
                <div class="form-group"><input v-model="filter.endDate" type="date" @change="applyFilter" /></div>
                <button class="btn btn-outline btn-sm" @click="resetFilter">\u91cd\u7f6e</button>
            </div>
            <div class="table-wrapper">
                <table v-if="records.length > 0">
                    <thead><tr><th>\u5e8f\u53f7</th><th>\u64cd\u4f5c\u65f6\u95f4</th><th>\u64cd\u4f5c\u4eba\u5458</th><th>\u957f\u5ea6(mm)</th><th>\u901f\u5ea6</th><th>\u6a21\u5f0f</th><th>\u7535\u7f06\u89c4\u683c</th><th>\u8017\u65f6(\u79d2)</th><th>\u7ed3\u679c</th><th>\u64cd\u4f5c</th></tr></thead>
                    <tbody>
                        <tr v-for="(r, i) in records" :key="r.id">
                            <td>{{ (page - 1) * pageSize + i + 1 }}</td><td>{{ r.created_at }}</td><td>{{ r.operator }}</td>
                            <td>{{ r.length }}</td><td>{{ SPEED_MAP[r.speed] || r.speed }}</td><td>{{ MODE_MAP[r.mode] || r.mode }}</td>
                            <td>{{ r.cable_spec || '-' }}</td><td>{{ r.duration }}</td>
                            <td><span class="result-tag" :class="r.result">{{ RESULT_MAP[r.result] || r.result }}</span></td>
                            <td><button class="btn btn-outline btn-sm" @click="deleteRecord(r.id)">\u5220\u9664</button></td>
                        </tr>
                    </tbody>
                </table>
                <div v-else class="empty-state"><p>\u6682\u65e0\u64cd\u4f5c\u8bb0\u5f55</p></div>
            </div>
            <div class="pagination" v-if="totalPages > 1">
                <button class="btn btn-outline btn-sm" @click="prevPage" :disabled="page <= 1">\u4e0a\u4e00\u9875</button>
                <span class="page-info">{{ page }} / {{ totalPages }}</span>
                <button class="btn btn-outline btn-sm" @click="nextPage" :disabled="page >= totalPages">\u4e0b\u4e00\u9875</button>
            </div>
        </div>
    </div>
    `
});

app.component('device-page', {
    setup() {
        const deviceStatus = ref({ online: false, work_state: 'idle', current_task: '', updated_at: '' });
        const stats = ref({ todayCount: 0, todayLength: 0, totalCount: 0, totalLength: 0 });
        let timer = null;

        async function loadStatus() { try { deviceStatus.value = await api.get('/api/device/status'); } catch (e) { } }
        async function loadStats() { try { stats.value = await api.get('/api/device/stats'); } catch (e) { } }

        function stateClass(s) { return s === 'running' ? 'running' : s === 'idle' ? 'idle' : 'offline'; }

        onMounted(() => { loadStatus(); loadStats(); timer = setInterval(() => { loadStatus(); loadStats(); }, 5000); });
        onUnmounted(() => { if (timer) clearInterval(timer); });

        return { deviceStatus, stats, stateClass, STATE_MAP };
    },
    template: `
    <div>
        <div class="page-header"><h1>\u8bbe\u5907\u72b6\u6001</h1></div>
        <div class="card">
            <div class="card-title">\u8bbe\u5907\u4fe1\u606f</div>
            <div class="device-info-grid">
                <div class="device-info-item"><div class="info-label">\u8fde\u63a5\u72b6\u6001</div><span class="status-indicator" :class="deviceStatus.online ? 'online' : 'offline'"><span class="status-dot"></span>{{ deviceStatus.online ? '\u5728\u7ebf' : '\u79bb\u7ebf' }}</span></div>
                <div class="device-info-item"><div class="info-label">\u5de5\u4f5c\u72b6\u6001</div><span class="status-indicator" :class="stateClass(deviceStatus.work_state)"><span class="status-dot"></span>{{ STATE_MAP[deviceStatus.work_state] || deviceStatus.work_state }}</span></div>
                <div class="device-info-item"><div class="info-label">\u5f53\u524d\u4efb\u52a1</div><div class="info-value">{{ deviceStatus.current_task || '\u65e0' }}</div></div>
                <div class="device-info-item"><div class="info-label">\u72b6\u6001\u66f4\u65b0\u65f6\u95f4</div><div class="info-value">{{ deviceStatus.updated_at || '-' }}</div></div>
            </div>
        </div>
        <div class="stat-cards">
            <div class="stat-card"><div class="label">\u4eca\u65e5\u64cd\u4f5c\u6b21\u6570</div><div class="value">{{ stats.todayCount }}<span class="unit">\u6b21</span></div></div>
            <div class="stat-card"><div class="label">\u4eca\u65e5\u5265\u7ebf\u957f\u5ea6</div><div class="value">{{ stats.todayLength }}<span class="unit">mm</span></div></div>
            <div class="stat-card"><div class="label">\u7d2f\u8ba1\u64cd\u4f5c\u6b21\u6570</div><div class="value">{{ stats.totalCount }}<span class="unit">\u6b21</span></div></div>
            <div class="stat-card"><div class="label">\u7d2f\u8ba1\u5265\u7ebf\u957f\u5ea6</div><div class="value">{{ stats.totalLength }}<span class="unit">mm</span></div></div>
        </div>
    </div>
    `
});

app.component('users-page', {
    setup(props, { emit }) {
        const users = ref([]);
        const showModal = ref(false);
        const editingUser = reactive({ id: null, username: '', password: '', role: 'operator' });
        const showPwdModal = ref(false);
        const pwdForm = reactive({ id: null, oldPassword: '', newPassword: '' });

        async function loadUsers() { try { users.value = await api.get('/api/users'); } catch (e) { emit('toast', e.message, 'error'); } }

        function openAddModal() { editingUser.id = null; editingUser.username = ''; editingUser.password = ''; editingUser.role = 'operator'; showModal.value = true; }

        async function saveUser() {
            if (!editingUser.username || !editingUser.password) { emit('toast', '\u8bf7\u586b\u5199\u7528\u6237\u540d\u548c\u5bc6\u7801', 'warning'); return; }
            try { await api.post('/api/users', { username: editingUser.username, password: editingUser.password, role: editingUser.role }); showModal.value = false; emit('toast', '\u7528\u6237\u521b\u5efa\u6210\u529f', 'success'); loadUsers(); } catch (e) { emit('toast', e.message, 'error'); }
        }

        function openPwdModal(userId) { pwdForm.id = userId; pwdForm.oldPassword = ''; pwdForm.newPassword = ''; showPwdModal.value = true; }

        async function changePassword() {
            if (!pwdForm.newPassword) { emit('toast', '\u8bf7\u8f93\u5165\u65b0\u5bc6\u7801', 'warning'); return; }
            try { await api.put('/api/users/' + pwdForm.id + '/password', { oldPassword: pwdForm.oldPassword, newPassword: pwdForm.newPassword }); showPwdModal.value = false; emit('toast', '\u5bc6\u7801\u4fee\u6539\u6210\u529f', 'success'); } catch (e) { emit('toast', e.message, 'error'); }
        }

        function deleteUser(user) {
            emit('confirm', '\u786e\u8ba4\u5220\u9664\u7528\u6237 "' + user.username + '"\uff1f', async () => {
                try { await api.del('/api/users/' + user.id); emit('toast', '\u7528\u6237\u5df2\u5220\u9664', 'success'); loadUsers(); } catch (e) { emit('toast', e.message, 'error'); }
            });
        }

        function roleLabel(r) { return r === 'admin' ? '\u7ba1\u7406\u5458' : '\u64cd\u4f5c\u5458'; }

        onMounted(loadUsers);

        return { users, showModal, editingUser, showPwdModal, pwdForm, openAddModal, saveUser, openPwdModal, changePassword, deleteUser, roleLabel };
    },
    template: `
    <div>
        <div class="page-header"><h1>\u7528\u6237\u7ba1\u7406</h1><button class="btn btn-outline btn-sm" @click="openAddModal">\u6dfb\u52a0\u7528\u6237</button></div>
        <div class="card">
            <div class="table-wrapper">
                <table v-if="users.length > 0">
                    <thead><tr><th>ID</th><th>\u7528\u6237\u540d</th><th>\u89d2\u8272</th><th>\u521b\u5efa\u65f6\u95f4</th><th>\u64cd\u4f5c</th></tr></thead>
                    <tbody>
                        <tr v-for="u in users" :key="u.id">
                            <td>{{ u.id }}</td><td>{{ u.username }}</td><td>{{ roleLabel(u.role) }}</td><td>{{ u.created_at }}</td>
                            <td><button class="btn btn-outline btn-sm" @click="openPwdModal(u.id)" style="margin-right:4px">\u6539\u5bc6</button><button class="btn btn-danger btn-sm" @click="deleteUser(u)" v-if="u.role !== 'admin'">\u5220\u9664</button></td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
        <div class="modal-overlay" v-if="showModal" @click.self="showModal = false">
            <div class="modal"><h3>\u6dfb\u52a0\u7528\u6237</h3><div class="form-group"><label>\u7528\u6237\u540d</label><input v-model="editingUser.username" /></div><div class="form-group"><label>\u5bc6\u7801</label><input v-model="editingUser.password" type="password" /></div><div class="form-group"><label>\u89d2\u8272</label><select v-model="editingUser.role"><option value="operator">\u64cd\u4f5c\u5458</option><option value="admin">\u7ba1\u7406\u5458</option></select></div><div class="modal-actions"><button class="btn btn-outline" @click="showModal = false">\u53d6\u6d88</button><button class="btn btn-primary" @click="saveUser" style="width:auto">\u786e\u8ba4</button></div></div>
        </div>
        <div class="modal-overlay" v-if="showPwdModal" @click.self="showPwdModal = false">
            <div class="modal"><h3>\u4fee\u6539\u5bc6\u7801</h3><div class="form-group"><label>\u539f\u5bc6\u7801</label><input v-model="pwdForm.oldPassword" type="password" /></div><div class="form-group"><label>\u65b0\u5bc6\u7801</label><input v-model="pwdForm.newPassword" type="password" /></div><div class="modal-actions"><button class="btn btn-outline" @click="showPwdModal = false">\u53d6\u6d88</button><button class="btn btn-primary" @click="changePassword" style="width:auto">\u786e\u8ba4</button></div></div>
        </div>
    </div>
    `
});

app.component('statistics-page', {
    setup(props, { emit }) {
        const dailyData = ref([]);
        const operatorData = ref([]);
        const cableData = ref([]);
        const summaryData = ref({});
        const days = ref(7);

        async function loadData() {
            try {
                dailyData.value = await api.get('/api/statistics/daily?days=' + days.value);
                operatorData.value = await api.get('/api/statistics/operators');
                cableData.value = await api.get('/api/statistics/cable-stats');
                summaryData.value = await api.get('/api/statistics/summary');
            } catch (e) { }
        }

        function formatLength(v) { return v ? (v > 0 ? v.toFixed(0) : '0') : '0'; }
        function formatRate(v) { return v ? v.toFixed(1) : '0'; }

        onMounted(() => { loadData(); });

        return { dailyData, operatorData, cableData, summaryData, days, formatLength, formatRate, loadData };
    },
    template: `
    <div>
        <div class="page-header"><h1>数据统计</h1><button class="btn btn-outline btn-sm" @click="loadData">刷新</button></div>
        <div class="stat-cards" style="grid-template-columns: repeat(4, 1fr)">
            <div class="stat-card"><div class="label">总作业次数</div><div class="value">{{ summaryData.totalTasks || 0 }}<span class="unit">次</span></div></div>
            <div class="stat-card"><div class="label">总剥线长度</div><div class="value">{{ formatLength(summaryData.totalLength) }}<span class="unit">mm</span></div></div>
            <div class="stat-card"><div class="label">日均作业</div><div class="value">{{ summaryData.avgDailyTasks || 0 }}<span class="unit">次</span></div></div>
            <div class="stat-card"><div class="label">成功率</div><div class="value">{{ formatRate(summaryData.successRate) }}<span class="unit">%</span></div></div>
        </div>
        <div class="control-panel">
            <div class="card">
                <div class="card-title">日作业量趋势</div>
                <div style="margin-bottom:12px"><label>统计周期：</label><select v-model="days" @change="loadData" style="width:120px"><option value="7">最近7天</option><option value="14">最近14天</option><option value="30">最近30天</option></select></div>
                <div class="table-wrapper">
                    <table v-if="dailyData.length > 0">
                        <thead><tr><th>日期</th><th>作业次数</th><th>剥线长度(mm)</th><th>成功</th><th>失败</th><th>中断</th></tr></thead>
                        <tbody>
                            <tr v-for="d in dailyData" :key="d.date">
                                <td>{{ d.date }}</td><td>{{ d.count }}</td><td>{{ formatLength(d.total_length) }}</td>
                                <td><span style="color:var(--success)">{{ d.success_count }}</span></td>
                                <td><span style="color:var(--danger)">{{ d.failed_count }}</span></td>
                                <td><span style="color:var(--warning)">{{ d.interrupted_count }}</span></td>
                            </tr>
                        </tbody>
                    </table>
                    <div v-else class="empty-state"><p>暂无统计数据</p></div>
                </div>
            </div>
            <div class="card">
                <div class="card-title">操作员工作量</div>
                <div class="table-wrapper">
                    <table v-if="operatorData.length > 0">
                        <thead><tr><th>操作员</th><th>总次数</th><th>成功次数</th><th>剥线总长(mm)</th><th>总耗时(秒)</th></tr></thead>
                        <tbody>
                            <tr v-for="o in operatorData" :key="o.operator">
                                <td>{{ o.operator }}</td><td>{{ o.total_count }}</td><td>{{ o.success_count }}</td>
                                <td>{{ formatLength(o.total_length) }}</td><td>{{ o.total_duration ? o.total_duration.toFixed(1) : '0' }}</td>
                            </tr>
                        </tbody>
                    </table>
                    <div v-else class="empty-state"><p>暂无数据</p></div>
                </div>
            </div>
        </div>
        <div class="card">
            <div class="card-title">电缆规格统计</div>
            <div class="table-wrapper">
                <table v-if="cableData.length > 0">
                    <thead><tr><th>规格</th><th>使用次数</th><th>剥线总长(mm)</th><th>平均耗时(秒)</th></tr></thead>
                    <tbody>
                        <tr v-for="c in cableData" :key="c.cable_spec">
                            <td>{{ c.cable_spec || '未指定' }}</td><td>{{ c.count }}</td><td>{{ formatLength(c.total_length) }}</td><td>{{ c.avg_duration ? c.avg_duration.toFixed(2) : '0' }}</td>
                        </tr>
                    </tbody>
                </table>
                <div v-else class="empty-state"><p>暂无数据</p></div>
            </div>
        </div>
    </div>
    `
});

app.component('alarms-page', {
    setup(props, { emit }) {
        const alarms = ref([]);
        const page = ref(1);
        const pageSize = ref(20);
        const total = ref(0);
        const level = ref('all');
        const startDate = ref('');
        const endDate = ref('');

        async function loadData() {
            try {
                const params = new URLSearchParams({ page: page.value, pageSize: pageSize.value });
                if (level.value !== 'all') params.append('level', level.value);
                if (startDate.value) params.append('startDate', startDate.value);
                if (endDate.value) params.append('endDate', endDate.value);
                const d = await api.get('/api/alarms?' + params.toString());
                alarms.value = d.records;
                total.value = d.total;
            } catch (e) { }
        }

        async function resolveAlarm(id) {
            try { await api.put('/api/alarms/' + id + '/resolve'); emit('toast', '报警已处理', 'success'); loadData(); } catch (e) { emit('toast', e.message, 'error'); }
        }

        async function deleteAlarm(id) {
            try { await api.del('/api/alarms/' + id); emit('toast', '报警记录已删除', 'success'); loadData(); } catch (e) { emit('toast', e.message, 'error'); }
        }

        function levelClass(l) { return { critical: 'critical', warning: 'warning', info: 'info' }[l] || ''; }
        function levelLabel(l) { return { critical: '严重', warning: '警告', info: '通知' }[l] || l; }

        function changePage(p) { page.value = p; loadData(); }

        onMounted(() => { loadData(); });

        return { alarms, page, pageSize, total, level, startDate, endDate, loadData, resolveAlarm, deleteAlarm, levelClass, levelLabel, changePage };
    },
    template: `
    <div>
        <div class="page-header"><h1>报警日志</h1></div>
        <div class="filter-bar">
            <div class="form-group"><label>报警等级</label><select v-model="level" @change="loadData"><option value="all">全部</option><option value="critical">严重</option><option value="warning">警告</option><option value="info">通知</option></select></div>
            <div class="form-group"><label>开始日期</label><input v-model="startDate" type="date" @change="loadData" /></div>
            <div class="form-group"><label>结束日期</label><input v-model="endDate" type="date" @change="loadData" /></div>
            <button class="btn btn-outline btn-sm" @click="loadData">查询</button>
        </div>
        <div class="card">
            <div class="table-wrapper">
                <table v-if="alarms.length > 0">
                    <thead><tr><th>时间</th><th>等级</th><th>代码</th><th>报警信息</th><th>操作员</th><th>状态</th><th>操作</th></tr></thead>
                    <tbody>
                        <tr v-for="a in alarms" :key="a.id">
                            <td>{{ a.created_at }}</td>
                            <td><span class="result-tag" :class="levelClass(a.level)">{{ levelLabel(a.level) }}</span></td>
                            <td>{{ a.code }}</td>
                            <td>{{ a.message }}</td>
                            <td>{{ a.operator || '系统' }}</td>
                            <td><span :style="{ color: a.resolved ? 'var(--success)' : 'var(--danger)' }">{{ a.resolved ? '已处理' : '未处理' }}</span></td>
                            <td>
                                <button v-if="!a.resolved" class="btn btn-outline btn-sm" @click="resolveAlarm(a.id)" style="margin-right:4px">处理</button>
                                <button class="btn btn-danger btn-sm" @click="deleteAlarm(a.id)">删除</button>
                            </td>
                        </tr>
                    </tbody>
                </table>
                <div v-else class="empty-state"><p>暂无报警记录</p></div>
            </div>
            <div class="pagination" v-if="total > pageSize">
                <button class="btn btn-outline btn-sm" @click="changePage(page - 1)" :disabled="page <= 1">上一页</button>
                <span class="page-info">{{ page }} / {{ Math.ceil(total / pageSize) }}</span>
                <button class="btn btn-outline btn-sm" @click="changePage(page + 1)" :disabled="page >= Math.ceil(total / pageSize)">下一页</button>
            </div>
        </div>
    </div>
    `
});

app.component('maintenance-page', {
    setup(props, { emit }) {
        const records = ref([]);
        const page = ref(1);
        const pageSize = ref(20);
        const total = ref(0);
        const type = ref('all');
        const startDate = ref('');
        const endDate = ref('');
        const showModal = ref(false);
        const editingRecord = reactive({ id: null, type: 'daily', maintain_date: '', description: '', result: '', next_date: '' });

        async function loadData() {
            try {
                const params = new URLSearchParams({ page: page.value, pageSize: pageSize.value });
                if (type.value !== 'all') params.append('type', type.value);
                if (startDate.value) params.append('startDate', startDate.value);
                if (endDate.value) params.append('endDate', endDate.value);
                const d = await api.get('/api/maintenance?' + params.toString());
                records.value = d.records;
                total.value = d.total;
            } catch (e) { }
        }

        function openAddModal() { editingRecord.id = null; editingRecord.type = 'daily'; editingRecord.maintain_date = ''; editingRecord.description = ''; editingRecord.result = ''; editingRecord.next_date = ''; showModal.value = true; }

        async function saveRecord() {
            if (!editingRecord.maintain_date || !editingRecord.description) { emit('toast', '请填写完整信息', 'warning'); return; }
            try {
                if (editingRecord.id) { await api.put('/api/maintenance/' + editingRecord.id, editingRecord); emit('toast', '记录已更新', 'success'); }
                else { await api.post('/api/maintenance', editingRecord); emit('toast', '记录已添加', 'success'); }
                showModal.value = false; loadData();
            } catch (e) { emit('toast', e.message, 'error'); }
        }

        async function deleteRecord(id) {
            try { await api.del('/api/maintenance/' + id); emit('toast', '记录已删除', 'success'); loadData(); } catch (e) { emit('toast', e.message, 'error'); }
        }

        function typeLabel(t) { return { daily: '日常维护', weekly: '周常维护', monthly: '月度维护', repair: '维修', calibration: '校准' }[t] || t; }

        function changePage(p) { page.value = p; loadData(); }

        onMounted(() => { loadData(); });

        return { records, page, pageSize, total, type, startDate, endDate, showModal, editingRecord, loadData, openAddModal, saveRecord, deleteRecord, typeLabel, changePage };
    },
    template: `
    <div>
        <div class="page-header"><h1>维护记录</h1><button class="btn btn-primary btn-sm" @click="openAddModal">添加记录</button></div>
        <div class="filter-bar">
            <div class="form-group"><label>维护类型</label><select v-model="type" @change="loadData"><option value="all">全部</option><option value="daily">日常维护</option><option value="weekly">周常维护</option><option value="monthly">月度维护</option><option value="repair">维修</option><option value="calibration">校准</option></select></div>
            <div class="form-group"><label>开始日期</label><input v-model="startDate" type="date" @change="loadData" /></div>
            <div class="form-group"><label>结束日期</label><input v-model="endDate" type="date" @change="loadData" /></div>
            <button class="btn btn-outline btn-sm" @click="loadData">查询</button>
        </div>
        <div class="card">
            <div class="table-wrapper">
                <table v-if="records.length > 0">
                    <thead><tr><th>维护日期</th><th>类型</th><th>描述</th><th>操作员</th><th>结果</th><th>下次日期</th><th>操作</th></tr></thead>
                    <tbody>
                        <tr v-for="r in records" :key="r.id">
                            <td>{{ r.maintain_date }}</td><td>{{ typeLabel(r.type) }}</td><td>{{ r.description }}</td>
                            <td>{{ r.operator }}</td><td>{{ r.result || '-' }}</td><td>{{ r.next_date || '-' }}</td>
                            <td><button class="btn btn-danger btn-sm" @click="deleteRecord(r.id)">删除</button></td>
                        </tr>
                    </tbody>
                </table>
                <div v-else class="empty-state"><p>暂无维护记录</p></div>
            </div>
            <div class="pagination" v-if="total > pageSize">
                <button class="btn btn-outline btn-sm" @click="changePage(page - 1)" :disabled="page <= 1">上一页</button>
                <span class="page-info">{{ page }} / {{ Math.ceil(total / pageSize) }}</span>
                <button class="btn btn-outline btn-sm" @click="changePage(page + 1)" :disabled="page >= Math.ceil(total / pageSize)">下一页</button>
            </div>
        </div>
        <div class="modal-overlay" v-if="showModal" @click.self="showModal = false">
            <div class="modal"><h3>{{ editingRecord.id ? '编辑' : '添加' }}维护记录</h3>
                <div class="form-group"><label>维护类型</label><select v-model="editingRecord.type"><option value="daily">日常维护</option><option value="weekly">周常维护</option><option value="monthly">月度维护</option><option value="repair">维修</option><option value="calibration">校准</option></select></div>
                <div class="form-group"><label>维护日期</label><input v-model="editingRecord.maintain_date" type="date" /></div>
                <div class="form-group"><label>维护描述</label><textarea v-model="editingRecord.description" rows="3"></textarea></div>
                <div class="form-group"><label>维护结果</label><input v-model="editingRecord.result" /></div>
                <div class="form-group"><label>下次维护日期</label><input v-model="editingRecord.next_date" type="date" /></div>
                <div class="modal-actions"><button class="btn btn-outline" @click="showModal = false">取消</button><button class="btn btn-primary" @click="saveRecord" style="width:auto">确认</button></div>
            </div>
        </div>
    </div>
    `
});

app.component('settings-page', {
    setup(props, { emit }) {
        const settings = ref({});
        const showModal = ref(false);
        const editingKey = ref('');
        const editingValue = ref('');
        const editingDesc = ref('');

        async function loadSettings() {
            try { settings.value = await api.get('/api/settings'); } catch (e) { }
        }

        function openEditModal(key) {
            editingKey.value = key;
            editingValue.value = settings.value[key]?.value || '';
            editingDesc.value = settings.value[key]?.description || '';
            showModal.value = true;
        }

        async function saveSetting() {
            if (!editingKey.value) { emit('toast', '设置项键不能为空', 'warning'); return; }
            try {
                await api.put('/api/settings', { key: editingKey.value, value: editingValue.value, description: editingDesc.value });
                emit('toast', '设置已保存', 'success');
                showModal.value = false;
                loadSettings();
            } catch (e) { emit('toast', e.message, 'error'); }
        }

        onMounted(() => { loadSettings(); });

        return { settings, showModal, editingKey, editingValue, editingDesc, loadSettings, openEditModal, saveSetting };
    },
    template: `
    <div>
        <div class="page-header"><h1>系统设置</h1></div>
        <div class="card">
            <div class="table-wrapper">
                <table>
                    <thead><tr><th>设置项</th><th>当前值</th><th>描述</th><th>操作</th></tr></thead>
                    <tbody>
                        <tr v-for="(s, key) in settings" :key="key">
                            <td><strong>{{ key }}</strong></td><td>{{ s.value }}</td><td>{{ s.description }}</td>
                            <td><button class="btn btn-outline btn-sm" @click="openEditModal(key)">修改</button></td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
        <div class="modal-overlay" v-if="showModal" @click.self="showModal = false">
            <div class="modal"><h3>修改设置</h3>
                <div class="form-group"><label>设置项</label><input v-model="editingKey" :disabled="true" /></div>
                <div class="form-group"><label>设置值</label><input v-model="editingValue" /></div>
                <div class="form-group"><label>描述</label><input v-model="editingDesc" /></div>
                <div class="modal-actions"><button class="btn btn-outline" @click="showModal = false">取消</button><button class="btn btn-primary" @click="saveSetting" style="width:auto">确认</button></div>
            </div>
        </div>
    </div>
    `
});

app.component('logs-page', {
    setup(props, { emit }) {
        const records = ref([]);
        const page = ref(1);
        const pageSize = ref(20);
        const total = ref(0);
        const action = ref('all');
        const operator = ref('all');
        const startDate = ref('');
        const endDate = ref('');
        const actions = ref([]);
        const operators = ref([]);
        const stats = ref({ todayCount: 0, weekCount: 0, byAction: [], byOperator: [] });

        async function loadData() {
            try {
                const params = new URLSearchParams({ page: page.value, pageSize: pageSize.value });
                if (action.value !== 'all') params.append('action', action.value);
                if (operator.value !== 'all') params.append('operator', operator.value);
                if (startDate.value) params.append('startDate', startDate.value);
                if (endDate.value) params.append('endDate', endDate.value);
                const d = await api.get('/api/logs?' + params.toString());
                records.value = d.records;
                total.value = d.total;
            } catch (e) { }
        }

        async function loadFilters() {
            try {
                actions.value = await api.get('/api/logs/actions');
                operators.value = await api.get('/api/logs/operators');
            } catch (e) { }
        }

        async function loadStats() {
            try {
                stats.value = await api.get('/api/logs/stats');
            } catch (e) { }
        }

        function changePage(p) {
            page.value = p;
            loadData();
        }

        function formatDate(d) {
            if (!d) return '';
            return new Date(d).toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
        }

        async function cleanup() {
            if (!confirm('确定要清理30天前的日志吗？')) return;
            try {
                await api.post('/api/logs/cleanup', { days: 30 });
                emit('toast', '日志清理完成', 'success');
                loadData();
                loadStats();
            } catch (e) { emit('toast', e.message, 'error'); }
        }

        onMounted(() => { loadData(); loadFilters(); loadStats(); });

        return { records, page, pageSize, total, action, operator, startDate, endDate, actions, operators, stats, changePage, formatDate, cleanup, loadData };
    },
    template: `
    <div>
        <div class="page-header"><h1>设置日志</h1><button class="btn btn-outline btn-sm" @click="cleanup">清理日志</button></div>
        <div class="card-grid">
            <div class="stat-card"><div class="stat-label">今日操作</div><div class="stat-value">{{ stats.todayCount }}</div></div>
            <div class="stat-card"><div class="stat-label">本周操作</div><div class="stat-value">{{ stats.weekCount }}</div></div>
        </div>
        <div class="card">
            <div class="filter-bar">
                <select v-model="action" @change="loadData">
                    <option value="all">全部操作</option>
                    <option v-for="a in actions" :key="a" :value="a">{{ a }}</option>
                </select>
                <select v-model="operator" @change="loadData">
                    <option value="all">全部操作员</option>
                    <option v-for="o in operators" :key="o" :value="o">{{ o }}</option>
                </select>
                <input type="date" v-model="startDate" @change="loadData" />
                <input type="date" v-model="endDate" @change="loadData" />
            </div>
            <div class="table-wrapper">
                <table v-if="records.length > 0">
                    <thead><tr><th>时间</th><th>操作</th><th>设置项</th><th>操作员</th></tr></thead>
                    <tbody>
                        <tr v-for="r in records" :key="r.id">
                            <td>{{ formatDate(r.created_at) }}</td><td>{{ r.action }}</td><td>{{ r.target_key }}</td><td>{{ r.operator }}</td>
                        </tr>
                    </tbody>
                </table>
                <div v-else class="empty-state"><p>暂无日志记录</p></div>
            </div>
            <div class="pagination" v-if="total > pageSize">
                <button class="btn btn-outline btn-sm" @click="changePage(page - 1)" :disabled="page <= 1">上一页</button>
                <span class="page-info">{{ page }} / {{ Math.ceil(total / pageSize) }}</span>
                <button class="btn btn-outline btn-sm" @click="changePage(page + 1)" :disabled="page >= Math.ceil(total / pageSize)">下一页</button>
            </div>
        </div>
    </div>
    `
});

app.mount('#app');
