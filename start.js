const express = require('express');
const cors = require('cors');
const compression = require('compression');
const path = require('path');

const SELF_URL = (process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(cors());
app.use(compression());
app.use(express.json({ limit: '1mb' }));

// جميع الوحدات الأصلية محفوظة، وكل وحدة لها بادئة مستقلة لمنع تعارض المسارات.
const modules = [
  ['/topcinma', './topcinma'],
  ['/dramalive', './dramalive_api'],
  ['/floratv', './laroza_api'],
  ['/xtream', './Xtream'],
  ['/sham', './sham'],
  ['/sports', './yacintv'],
  ['/sports-web', './ytvweb'],
  ['/youtube', './yt'],
  ['/relay', './relay']
];

for (const [prefix, file] of modules) {
  app.use(prefix, require(file));
}

app.get('/health', (req, res) => res.json({
  status: 'ok',
  service: 'Alameeere Unified API',
  keepAlive: Boolean(SELF_URL),
  modules: modules.map(([prefix]) => prefix)
}));

app.get('/api', (req, res) => res.json({
  name: 'Alameeere Unified API',
  modules: {
    topcinma: '/topcinma',
    dramalive: '/dramalive',
    floratv: '/floratv',
    xtream: '/xtream',
    sham: '/sham',
    sports: '/sports',
    sportsWeb: '/sports-web',
    youtube: '/youtube',
    relay: '/relay'
  },
  health: '/health'
}));

// صفحة تعريفية بسيطة للخدمة (يمكن أيضاً استضافة docs على GitHub Pages).
app.use(express.static(path.join(__dirname, 'docs')));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'docs', 'index.html')));

// إبقاء الخادم مستيقظاً: خطة Render المجانية تنوّم الخادم بعد 15 دقيقة بدون زيارات،
// وأول طلب بعدها يتأخر 30-60 ثانية. نرسل طلباً لأنفسنا كل 10 دقائق لمنع النوم.
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Alameeere Unified API running on ${PORT}`));

if (SELF_URL) {
  setInterval(() => { fetch(SELF_URL + '/health').catch(() => {}); }, 10 * 60 * 1000);
}
