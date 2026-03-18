/* ── GA4 Live Dashboard JS ── */

const CHART_COLORS = [
  '#6c63ff','#00c6a7','#ff5c7c','#ffc047','#36a2eb',
  '#ff9f40','#9966ff','#4bc0c0','#ff6384','#c9cbcf',
];

/* ── State ── */
const state = {
  preset: '7',
  startDate: null,
  endDate: null,
  country: 'all',
  activeTab: 'overview',
  sortCol: 'pageviews',
  sortDir: 'desc',
  pagesData: [],
  charts: {},
  refreshTimer: null,
};

/* ── Helpers ── */
function fmt(n, decimals = 0) {
  if (n === undefined || n === null) return '—';
  const num = parseFloat(n);
  if (isNaN(num)) return '—';
  if (decimals > 0) return num.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return Math.round(num).toLocaleString();
}

function fmtDuration(seconds) {
  const s = Math.round(parseFloat(seconds));
  if (isNaN(s)) return '—';
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}m ${sec}s`;
}

function fmtCurrency(v) {
  return '$' + parseFloat(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function buildQuery() {
  const params = new URLSearchParams();
  if (state.preset === 'custom' && state.startDate && state.endDate) {
    params.set('start_date', state.startDate);
    params.set('end_date', state.endDate);
  } else {
    params.set('preset', state.preset);
  }
  if (state.country && state.country !== 'all') {
    params.set('country', state.country);
  }
  return params.toString();
}

async function apiFetch(path) {
  const res = await fetch(`${path}?${buildQuery()}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function destroyChart(key) {
  if (state.charts[key]) {
    state.charts[key].destroy();
    delete state.charts[key];
  }
}

function setLastUpdated() {
  const el = document.getElementById('last-updated');
  if (el) el.textContent = 'Updated ' + new Date().toLocaleTimeString();
}

/* ── Overview Tab ── */
function renderOverview(data) {
  const grid = document.getElementById('overview-kpis');
  if (data.error) {
    grid.innerHTML = `<p class="error-msg">Error: ${data.error}</p>`;
    return;
  }

  const cards = [
    { label: 'Total Users', value: fmt(data.totalUsers) },
    { label: 'New Users', value: fmt(data.newUsers) },
    { label: 'Returning Users', value: fmt(data.returningUsers) },
    { label: 'Sessions', value: fmt(data.sessions) },
    { label: 'Pageviews', value: fmt(data.pageviews) },
    { label: 'Sessions / User', value: fmt(data.sessionsPerUser, 2) },
    { label: 'Pages / Session', value: fmt(data.pagesPerSession, 2) },
    { label: 'Avg Session Duration', value: fmtDuration(data.avgSessionDuration) },
    { label: 'Bounce Rate', value: fmt(data.bounceRate, 2) + '%' },
    { label: 'Revenue', value: fmtCurrency(data.revenue) },
    { label: 'Transactions', value: fmt(data.transactions) },
    { label: 'Avg Order Value', value: fmtCurrency(data.aov) },
    { label: 'Conversion Rate', value: fmt(data.conversionRate, 2) + '%' },
  ];

  grid.innerHTML = cards.map(c => `
    <div class="kpi-card">
      <div class="kpi-label">${c.label}</div>
      <div class="kpi-value">${c.value}</div>
    </div>
  `).join('');
}

/* ── Channels Tab ── */
function renderChannels(data) {
  if (data.error) {
    document.getElementById('tab-channels').innerHTML = `<p class="error-msg">Error: ${data.error}</p>`;
    return;
  }

  // Chart
  destroyChart('channel');
  const ctx = document.getElementById('channel-chart').getContext('2d');
  state.charts.channel = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: data.map(r => r.channel || '(none)'),
      datasets: [{
        data: data.map(r => r.sessions),
        backgroundColor: CHART_COLORS,
        borderWidth: 2,
        borderColor: '#1a1d27',
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { color: '#8b8fa8', font: { size: 12 } } },
        tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${fmt(ctx.raw)} sessions` } },
      },
    },
  });

  // Table
  const tbody = document.querySelector('#channel-table tbody');
  tbody.innerHTML = data.map(r => `
    <tr>
      <td>${r.channel || '(none)'}</td>
      <td>${fmt(r.users)}</td>
      <td>${fmt(r.sessions)}</td>
      <td class="muted">${fmt(r.bounceRate, 1)}%</td>
      <td class="muted">${fmt(r.conversionRate, 2)}%</td>
      <td>${fmtCurrency(r.revenue)}</td>
    </tr>
  `).join('');
}

/* ── Pages Tab ── */
function renderPagesTable(data) {
  const tbody = document.querySelector('#pages-table tbody');
  const search = document.getElementById('page-search').value.toLowerCase();
  const filtered = data.filter(r =>
    r.path.toLowerCase().includes(search) || r.title.toLowerCase().includes(search)
  );

  const sorted = [...filtered].sort((a, b) => {
    const v = state.sortDir === 'asc' ? 1 : -1;
    return a[state.sortCol] > b[state.sortCol] ? v : -v;
  });

  tbody.innerHTML = sorted.map(r => `
    <tr>
      <td class="truncate" title="${r.path}">${r.path}</td>
      <td>${fmt(r.pageviews)}</td>
      <td>${fmt(r.users)}</td>
      <td class="muted">${fmtDuration(r.avgDuration)}</td>
      <td class="muted">${fmt(r.entrances)}</td>
    </tr>
  `).join('');
}

function renderPages(data) {
  if (data.error) {
    document.getElementById('tab-pages').innerHTML = `<p class="error-msg">Error: ${data.error}</p>`;
    return;
  }
  state.pagesData = data;
  renderPagesTable(data);
}

/* ── Time Series Tab ── */
function getEnabledSeries() {
  return [...document.querySelectorAll('.series-toggles input[type="checkbox"]')]
    .filter(cb => cb.checked)
    .map(cb => cb.dataset.series);
}

const SERIES_CONFIG = {
  users:     { label: 'Users',     color: '#6c63ff' },
  newUsers:  { label: 'New Users', color: '#00c6a7' },
  sessions:  { label: 'Sessions',  color: '#ffc047' },
  pageviews: { label: 'Pageviews', color: '#ff5c7c' },
};

function renderTimeSeries(data) {
  if (data.error) {
    document.getElementById('tab-timeseries').innerHTML = `<p class="error-msg">Error: ${data.error}</p>`;
    return;
  }

  const labels = data.map(r => r.date);
  const enabled = getEnabledSeries();

  // Traffic chart
  destroyChart('timeseries');
  const ctx = document.getElementById('timeseries-chart').getContext('2d');
  state.charts.timeseries = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: enabled.map(key => ({
        label: SERIES_CONFIG[key].label,
        data: data.map(r => r[key]),
        borderColor: SERIES_CONFIG[key].color,
        backgroundColor: SERIES_CONFIG[key].color + '22',
        tension: 0.3,
        fill: false,
        pointRadius: data.length > 60 ? 0 : 3,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { color: '#8b8fa8', font: { size: 12 } } },
        tooltip: { backgroundColor: '#232635', titleColor: '#e8eaf6', bodyColor: '#8b8fa8' },
      },
      scales: {
        x: { ticks: { color: '#8b8fa8', maxTicksLimit: 12 }, grid: { color: '#2d3147' } },
        y: { ticks: { color: '#8b8fa8' }, grid: { color: '#2d3147' } },
      },
    },
  });

  // Revenue chart
  destroyChart('revenue');
  const rCtx = document.getElementById('revenue-chart').getContext('2d');
  state.charts.revenue = new Chart(rCtx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Revenue ($)',
        data: data.map(r => r.revenue),
        backgroundColor: '#00c6a766',
        borderColor: '#00c6a7',
        borderWidth: 1,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#8b8fa8' } },
        tooltip: { callbacks: { label: ctx => ` $${parseFloat(ctx.raw).toFixed(2)}` } },
      },
      scales: {
        x: { ticks: { color: '#8b8fa8', maxTicksLimit: 12 }, grid: { color: '#2d3147' } },
        y: { ticks: { color: '#8b8fa8', callback: v => '$' + v }, grid: { color: '#2d3147' } },
      },
    },
  });
}

/* ── Countries Tab ── */
function renderCountries(data) {
  if (data.error) {
    document.getElementById('tab-countries').innerHTML = `<p class="error-msg">Error: ${data.error}</p>`;
    return;
  }

  // Bar chart (top 10)
  const top10 = data.slice(0, 10);
  destroyChart('countries');
  const ctx = document.getElementById('countries-chart').getContext('2d');
  state.charts.countries = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: top10.map(r => r.country),
      datasets: [{
        label: 'Users',
        data: top10.map(r => r.users),
        backgroundColor: CHART_COLORS,
        borderRadius: 4,
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ` ${fmt(ctx.raw)} users` } },
      },
      scales: {
        x: { ticks: { color: '#8b8fa8' }, grid: { color: '#2d3147' } },
        y: { ticks: { color: '#8b8fa8' }, grid: { display: false } },
      },
    },
  });

  // Table
  const tbody = document.querySelector('#countries-table tbody');
  tbody.innerHTML = data.map(r => `
    <tr>
      <td>${r.country}</td>
      <td>${fmt(r.users)}</td>
      <td>${fmt(r.sessions)}</td>
      <td>${fmt(r.pageviews)}</td>
      <td>${fmtCurrency(r.revenue)}</td>
    </tr>
  `).join('');
}

/* ── Load active tab ── */
async function loadTab(tab) {
  state.activeTab = tab;
  try {
    if (tab === 'overview') {
      const data = await apiFetch('/api/overview');
      renderOverview(data);
    } else if (tab === 'channels') {
      const data = await apiFetch('/api/channels');
      renderChannels(data);
    } else if (tab === 'pages') {
      const data = await apiFetch('/api/pages');
      renderPages(data);
    } else if (tab === 'timeseries') {
      const data = await apiFetch('/api/timeseries');
      state.timeseriesData = data;
      renderTimeSeries(data);
    } else if (tab === 'countries') {
      const data = await apiFetch('/api/countries');
      renderCountries(data);
    }
    setLastUpdated();
  } catch (err) {
    console.error('Error loading tab', tab, err);
  }
}

/* ── Country dropdown population ── */
async function loadCountryList() {
  try {
    const countries = await fetch('/api/country-list').then(r => r.json());
    const sel = document.getElementById('country-select');
    countries.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      sel.appendChild(opt);
    });
  } catch (e) {
    console.warn('Could not load country list', e);
  }
}

/* ── Auto-refresh ── */
function scheduleRefresh() {
  clearTimeout(state.refreshTimer);
  state.refreshTimer = setTimeout(async () => {
    await loadTab(state.activeTab);
    scheduleRefresh();
  }, 60000);
}

/* ── Event Listeners ── */
function initEvents() {
  // Tabs
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(s => { s.classList.remove('active'); s.classList.add('hidden'); });
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      const section = document.getElementById(`tab-${tab}`);
      section.classList.remove('hidden');
      section.classList.add('active');
      loadTab(tab);
      scheduleRefresh();
    });
  });

  // Date presets
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.preset = btn.dataset.preset;
      if (state.preset === 'custom') {
        document.getElementById('custom-dates').classList.remove('hidden');
      } else {
        document.getElementById('custom-dates').classList.add('hidden');
        loadTab(state.activeTab);
        scheduleRefresh();
      }
    });
  });

  // Custom date apply
  document.getElementById('apply-dates').addEventListener('click', () => {
    state.startDate = document.getElementById('start-date').value;
    state.endDate = document.getElementById('end-date').value;
    if (state.startDate && state.endDate) {
      loadTab(state.activeTab);
      scheduleRefresh();
    }
  });

  // Country filter
  document.getElementById('country-select').addEventListener('change', e => {
    state.country = e.target.value;
    loadTab(state.activeTab);
    scheduleRefresh();
  });

  // Page search
  document.getElementById('page-search').addEventListener('input', () => {
    renderPagesTable(state.pagesData);
  });

  // Pages table sort
  document.querySelectorAll('#pages-table th.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.col;
      if (state.sortCol === col) {
        state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
      } else {
        state.sortCol = col;
        state.sortDir = 'desc';
      }
      document.querySelectorAll('#pages-table th').forEach(h => {
        h.classList.remove('active-sort', 'asc', 'desc');
        h.querySelector('.sort-icon').textContent = '↕';
      });
      th.classList.add('active-sort', state.sortDir);
      th.querySelector('.sort-icon').textContent = state.sortDir === 'desc' ? '↓' : '↑';
      renderPagesTable(state.pagesData);
    });
  });

  // Time series toggles
  document.querySelectorAll('.series-toggles input[type="checkbox"]').forEach(cb => {
    cb.addEventListener('change', () => {
      if (state.timeseriesData) renderTimeSeries(state.timeseriesData);
    });
  });
}

/* ── Init ── */
async function init() {
  initEvents();
  await loadCountryList();
  await loadTab('overview');
  scheduleRefresh();
}

document.addEventListener('DOMContentLoaded', init);
