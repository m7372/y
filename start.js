const express = require('express');
const cors = require('cors');
const compression = require('compression');
const path = require('path');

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
  ['/youtube', './yt']
];

for (const [prefix, file] of modules) {
  app.use(prefix, require(file));
}

app.get('/health', (req, res) => res.json({
  status: 'ok',
  service: 'Alameeere Unified API',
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
    youtube: '/youtube'
  },
  health: '/health'
}));

// صفحة تعريفية بسيطة للخدمة (يمكن أيضاً استضافة docs على GitHub Pages).
app.use(express.static(path.join(__dirname, 'docs')));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'docs', 'index.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Alameeere Unified API running on ${PORT}`));
