// WebMax WSD Platform v2 - BRD 1.0 - Node only, no npm install needed
// --- TEMP FIX: Reset demo users on Render ---
if (pathName === '/api/fix-login') {
  DB.users = [];
  const mk2 = (username, role, orgId, name) => ({ id: username, username, role, orgId, name, email: username + '@webmax.co.za', pass: hash('Pass123!') });
  DB.users.push(
    mk2('platform_admin', 'platform_admin', null, 'Platform Admin'),
    mk2('org_admin', 'org_admin', 'org1', 'Org Admin - Pretoria'),
    mk2('coordinator1', 'coordinator', 'org1', 'Coordinator Naledi'),
    mk2('facilitator1', 'facilitator', 'org1', 'Facilitator Kabelo'),
    mk2('assessor1', 'assessor', 'org1', 'Assessor Johan'),
    mk2('manager1', 'manager', 'org1', 'Manager Precious'),
    mk2('learner1', 'learner', 'org1', 'Learner Thandi')
  );
  save();
  return send(res, 200, { ok: true, msg: 'Demo users reset to Pass123!' });
}


const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const url = require('url');
const PORT = process.env.PORT || 3000;
const DATA_FILE = './data.json';

let DB;
try { DB = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch (e) { DB = null; }
if (!DB) {
  DB = {
    orgs: [
      { id: 'org1', name: 'WebMax Skills - Pretoria', contact: 'pretoria@webmax.co.za' },
      { id: 'org2', name: 'WebMax Skills - Johannesburg', contact: 'joburg@webmax.co.za' }
    ],
    users: [], learners: [], programmes: [], sessions: [],
    enrolments: [], attendance: [], assessments: [], certificates: [],
    audit: [], resets: []
  };
}
function save() { try { fs.writeFileSync(DATA_FILE, JSON.stringify(DB, null, 2)); } catch (e) {} }
function audit(actor, action, detail) {
  DB.audit.push({ id: Date.now(), at: new Date().toISOString(), actor: actor ? actor.username : 'system', orgId: actor ? (actor.orgId || '-') : '-', action, detail: String(detail || '') });
  save();
}
function hash(p, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(p, salt, 64).toString('hex');
}
function verify(p, stored) {
  try { const [s, h] = stored.split(':'); return crypto.timingSafeEqual(Buffer.from(h, 'hex'), crypto.scryptSync(p, s, 64)); } catch (e) { return false; }
}
function uid(p) { return p + Date.now().toString(36) + Math.floor(Math.random() * 999); }

if (!DB.users.length) {
  const mk = (username, role, orgId, name) => ({ id: username, username, role, orgId, name, email: username + '@webmax.co.za', pass: hash('Pass123!') });
  DB.users.push(
    mk('platform_admin', 'platform_admin', null, 'Platform Admin'),
    mk('org_admin', 'org_admin', 'org1', 'Org Admin - Pretoria'),
    mk('coordinator1', 'coordinator', 'org1', 'Coordinator Naledi'),
    mk('facilitator1', 'facilitator', 'org1', 'Facilitator Kabelo'),
    mk('assessor1', 'assessor', 'org1', 'Assessor Johan'),
    mk('manager1', 'manager', 'org1', 'Manager Precious'),
    mk('learner1', 'learner', 'org1', 'Learner Thandi')
  );
  DB.programmes.push(
    { id: 'p1', orgId: 'org1', title: 'SOFTWARE DEVELOPMENT', code: 'SD 101', objectives: 'Build websites, apps and software. No experience needed.', status: 'Published', duration: '12 Months' },
    { id: 'p2', orgId: 'org1', title: 'TECHNICAL SUPPORT', code: 'TSD 102', objectives: 'Fix computers, networks and help people with IT problems.', status: 'Published', duration: '6 Months' },
    { id: 'p3', orgId: 'org1', title: 'Computer Skills', code: 'WSD 103', objectives: 'Word, Excel, Email and Internet for beginners.', status: 'Draft', duration: '3 Months' },
    { id: 'p4', orgId: 'org2', title: 'SOFTWARE DEVELOPMENT', code: 'SD 101', objectives: 'Joburg cohort', status: 'Published', duration: '12 Months' }
  );
  DB.learners.push({ id: 'l1', orgId: 'org1', name: 'Thandi Mokoena', email: 'thandi@email.com', idNumber: '9901011234088', phone: '0821234567', course: 'SOFTWARE DEVELOPMENT', status: 'Active', createdAt: new Date().toISOString() });
  DB.sessions.push({ id: 's1', orgId: 'org1', programmeId: 'p1', title: 'Module 1 - Communication Basics', date: '2026-12-20', time: '09:00', venue: 'Room A', facilitatorId: 'facilitator1' });
  DB.enrolments.push({ id: 'e1', orgId: 'org1', learnerId: 'l1', programmeId: 'p1', status: 'Enrolled', date: '2026-12-01' });
  save();
}

let SESSIONS = {};
function getUser(req) {
  const cookie = req.headers.cookie || '';
  const m = cookie.match(/sid=([^;]+)/);
  if (!m) return null;
  const id = SESSIONS[m[1]];
  return id ? DB.users.find(u => u.id === id) : null;
}
function send(res, code, obj, headers = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify(obj));
}
function deny(res) { send(res, 403, { error: 'FORBIDDEN: Your role cannot do this. This is server-side RBAC working correctly.' }); }
function need(res, user, roles) {
  if (!user) { send(res, 401, { error: 'Not logged in. Please sign in.' }); return false; }
  if (!roles.includes(user.role)) { deny(res); return false; }
  return true;
}
function scope(user, list) { return user.role === 'platform_admin' ? list : list.filter(x => x.orgId === user.orgId); }
function tenantOk(user, rec) { if (!rec) return false; if (user.role === 'platform_admin') return true; return rec.orgId === user.orgId; }
function progressFor(learnerId, programmeId) {
  const att = DB.attendance.filter(a => a.learnerId === learnerId && a.status === 'Present');
  const totalSessions = DB.sessions.filter(s => s.programmeId === programmeId).length || 1;
  const assess = DB.assessments.filter(a => a.learnerId === learnerId && a.programmeId === programmeId);
  const pass = assess.find(a => a.result === 'Pass' || a.result === 'Competent');
  const attScore = Math.min(60, Math.round((att.length / totalSessions) * 60));
  const assScore = pass ? 40 : (assess.length ? 20 : 0);
  return { progress: Math.min(100, attScore + assScore), attendance: att.length, assessments: assess.length, passed: !!pass };
}

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url, true);
  const pathName = parsed.pathname;
  const method = req.method;
  let body = '';
  req.on('data', c => body += c);
  req.on('end', () => {
    let data = {};
    try { data = body ? JSON.parse(body) : {}; } catch (e) {}
    const user = getUser(req);

    // --- AUTH: WSD-FR-001 ---
    if (pathName === '/api/login' && method === 'POST') {
      const u = DB.users.find(x => x.username === data.username);
      if (!u || !verify(data.password || '', u.pass)) return send(res, 401, { error: 'Invalid username or password' });
      const sid = crypto.randomBytes(32).toString('hex'); SESSIONS[sid] = u.id;
      audit(u, 'LOGIN', 'User logged in');
      return send(res, 200, { user: { id: u.id, username: u.username, role: u.role, orgId: u.orgId, name: u.name } }, { 'Set-Cookie': 'sid=' + sid + '; HttpOnly; Path=/; SameSite=Lax' });
    }
    if (pathName === '/api/logout' && method === 'POST') {
      const m = (req.headers.cookie || '').match(/sid=([^;]+)/); if (m) delete SESSIONS[m[1]];
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; Path=/; Max-Age=0' });
    }
    if (pathName === '/api/me') return user ? send(res, 200, { user: { id: user.id, username: user.username, role: user.role, orgId: user.orgId, name: user.name } }) : send(res, 401, { error: 'Not logged in' });
    if (pathName === '/api/forgot' && method === 'POST') {
      const u = DB.users.find(x => x.email === data.email);
      if (!u) return send(res, 200, { msg: 'If an account exists, a reset link was sent.' });
      const t = crypto.randomBytes(20).toString('hex');
      DB.resets.push({ token: t, userId: u.id, exp: Date.now() + 3600000 }); save();
      return send(res, 200, { msg: 'Demo reset token (in production sent by email): ' + t });
    }
    if (pathName === '/api/reset' && method === 'POST') {
      const r = DB.resets.find(x => x.token === data.token && x.exp > Date.now());
      if (!r) return send(res, 400, { error: 'Invalid or expired token' });
      const u = DB.users.find(x => x.id === r.userId); u.pass = hash(data.newPassword);
      DB.resets = DB.resets.filter(x => x.token !== data.token); save();
      return send(res, 200, { ok: true });
    }

    // --- ORGS: WSD-FR-003, Platform Admin only ---
    if (pathName === '/api/orgs') {
      if (!need(res, user, ['platform_admin'])) return;
      if (method === 'GET') return send(res, 200, DB.orgs);
      if (method === 'POST') {
        if (!data.name) return send(res, 400, { error: 'Organisation name is required' });
        const o = { id: uid('org'), name: data.name, contact: data.contact || '' };
        DB.orgs.push(o); audit(user, 'CREATE_ORG', o.name); save(); return send(res, 201, o);
      }
    }
    // --- USERS: WSD-FR-002 ---
    if (pathName === '/api/users') {
      if (!need(res, user, ['platform_admin', 'org_admin'])) return;
      if (method === 'GET') return send(res, 200, scope(user, DB.users).map(({ pass, ...r }) => r));
      if (method === 'POST') {
        if (!data.username || !data.name || !data.role) return send(res, 400, { error: 'Name, username and role are required' });
        if (data.role === 'platform_admin' && user.role !== 'platform_admin') return deny(res);
        if (DB.users.find(x => x.username === data.username)) return send(res, 409, { error: 'Username already exists' });
        const nu = { id: uid('u'), username: data.username, role: data.role, orgId: user.role === 'platform_admin' ? (data.orgId || 'org1') : user.orgId, name: data.name, email: data.email || data.username + '@webmax.co.za', pass: hash(data.password || 'Pass123!') };
        DB.users.push(nu); audit(user, 'CREATE_USER', nu.username); save();
        return send(res, 201, { id: nu.id });
      }
    }
    // --- LEARNERS: WSD-FR-004/005 ---
    if (pathName === '/api/learners') {
      if (!need(res, user, ['platform_admin', 'org_admin', 'coordinator', 'manager', 'facilitator', 'assessor'])) return;
      if (method === 'GET') {
        let l = scope(user, DB.learners);
        if (parsed.query.search) { const q = parsed.query.search.toLowerCase(); l = l.filter(x => x.name.toLowerCase().includes(q) || x.email.toLowerCase().includes(q) || x.idNumber.includes(q)); }
        if (parsed.query.status) l = l.filter(x => x.status === parsed.query.status);
        return send(res, 200, l);
      }
      if (method === 'POST') {
        if (!need(res, user, ['platform_admin', 'org_admin', 'coordinator'])) return;
        if (!data.name || !data.email || !data.idNumber) return send(res, 400, { error: 'Name, Email and ID Number are required' });
        const orgId = user.role === 'platform_admin' ? (data.orgId || 'org1') : user.orgId;
        if (DB.learners.find(x => x.idNumber === data.idNumber && x.orgId === orgId)) return send(res, 409, { error: 'Duplicate learner: ID Number already exists in this organisation' });
        if (DB.learners.find(x => x.email === data.email && x.orgId === orgId)) return send(res, 409, { error: 'Duplicate learner: Email already exists in this organisation' });
        const nl = { id: uid('l'), orgId, name: data.name, email: data.email, idNumber: data.idNumber, phone: data.phone || '', course: data.course || '', status: 'Active', createdAt: new Date().toISOString() };
        DB.learners.push(nl); audit(user, 'CREATE_LEARNER', nl.name); save(); return send(res, 201, nl);
      }
    }
    if (pathName.startsWith('/api/learners/') && method === 'PUT') {
      if (!need(res, user, ['platform_admin', 'org_admin', 'coordinator'])) return;
      const l = DB.learners.find(x => x.id === pathName.split('/')[3]);
      if (!l || !tenantOk(user, l)) return deny(res);
      Object.assign(l, data); audit(user, 'UPDATE_LEARNER', l.name); save(); return send(res, 200, l);
    }
    // --- PROGRAMMES: WSD-FR-006/007 ---
    if (pathName === '/api/programmes') {
      if (!user) return send(res, 401, { error: 'Login required' });
      if (method === 'GET') return send(res, 200, scope(user, DB.programmes));
      if (method === 'POST') {
        if (!need(res, user, ['platform_admin', 'org_admin', 'coordinator'])) return;
        if (!data.title || !data.code) return send(res, 400, { error: 'Title and Code are required' });
        const p = { id: uid('p'), orgId: user.role === 'platform_admin' ? (data.orgId || 'org1') : user.orgId, title: data.title, code: data.code, objectives: data.objectives || '', status: data.status || 'Draft', duration: data.duration || '' };
        DB.programmes.push(p); audit(user, 'CREATE_PROGRAMME', p.title); save(); return send(res, 201, p);
      }
    }
    if (pathName.startsWith('/api/programmes/') && method === 'PUT') {
      if (!need(res, user, ['platform_admin', 'org_admin', 'coordinator'])) return;
      const p = DB.programmes.find(x => x.id === pathName.split('/')[3]);
      if (!p || !tenantOk(user, p)) return deny(res);
      Object.assign(p, data); audit(user, 'UPDATE_PROGRAMME', p.title); save(); return send(res, 200, p);
    }
    // --- SESSIONS: WSD-FR-008 ---
    if (pathName === '/api/sessions') {
      if (!user) return send(res, 401, { error: 'Login required' });
      if (method === 'GET') return send(res, 200, scope(user, DB.sessions));
      if (method === 'POST') {
        if (!need(res, user, ['platform_admin', 'org_admin', 'coordinator'])) return;
        if (!data.title || !data.programmeId || !data.date) return send(res, 400, { error: 'Title, Programme and Date are required' });
        const s = { id: uid('s'), orgId: user.role === 'platform_admin' ? (data.orgId || 'org1') : user.orgId, ...data };
        DB.sessions.push(s); audit(user, 'CREATE_SESSION', s.title); save(); return send(res, 201, s);
      }
    }
    // --- ENROLMENTS: WSD-FR-009 ---
    if (pathName === '/api/enrolments') {
      if (!need(res, user, ['platform_admin', 'org_admin', 'coordinator', 'manager', 'learner'])) return;
      if (method === 'GET') {
        let l = scope(user, DB.enrolments);
        if (user.role === 'learner') { const ln = DB.learners.find(x => x.email === user.email); l = l.filter(x => x.learnerId === (ln ? ln.id : '__none')); }
        return send(res, 200, l);
      }
      if (method === 'POST') {
        if (!need(res, user, ['platform_admin', 'org_admin', 'coordinator'])) return;
        const prog = DB.programmes.find(x => x.id === data.programmeId);
        if (!prog || !tenantOk(user, prog)) return deny(res);
        if (prog.status !== 'Published') return send(res, 400, { error: 'Cannot enrol into ' + prog.status + ' programme. Only Published programmes accept enrolments.' });
        const learner = DB.learners.find(x => x.id === data.learnerId);
        if (!learner || !tenantOk(user, learner)) return deny(res);
        if (DB.enrolments.find(x => x.learnerId === data.learnerId && x.programmeId === data.programmeId)) return send(res, 409, { error: 'Duplicate enrolment: Learner already enrolled in this programme' });
        const e = { id: uid('e'), orgId: prog.orgId, learnerId: data.learnerId, programmeId: data.programmeId, status: 'Enrolled', date: new Date().toISOString().slice(0, 10) };
        DB.enrolments.push(e); audit(user, 'ENROL', e.learnerId + ' -> ' + prog.title); save(); return send(res, 201, e);
      }
    }
    // --- ATTENDANCE: WSD-FR-010/011 ---
    if (pathName === '/api/attendance') {
      if (!need(res, user, ['platform_admin', 'org_admin', 'coordinator', 'facilitator', 'manager'])) return;
      if (method === 'GET') return send(res, 200, scope(user, DB.attendance));
      if (method === 'POST') {
        if (!need(res, user, ['facilitator', 'coordinator', 'org_admin'])) return;
        const sess = DB.sessions.find(x => x.id === data.sessionId);
        if (!sess || !tenantOk(user, sess)) return deny(res);
        if (user.role === 'facilitator' && sess.facilitatorId !== user.id) return send(res, 403, { error: 'Only the assigned facilitator can capture attendance for this session' });
        if (!['Present', 'Absent'].includes(data.status)) return send(res, 400, { error: 'Status must be Present or Absent' });
        if (data.status === 'Absent' && !data.reason) return send(res, 400, { error: 'Absence reason is required when Absent' });
        if (DB.attendance.find(x => x.sessionId === data.sessionId && x.learnerId === data.learnerId)) return send(res, 409, { error: 'Duplicate attendance: Already captured for this learner + session' });
        const a = { id: uid('a'), orgId: sess.orgId, sessionId: data.sessionId, learnerId: data.learnerId, status: data.status, reason: data.reason || '', by: user.username, at: new Date().toISOString() };
        DB.attendance.push(a); audit(user, 'ATTENDANCE', a.learnerId + ' ' + a.status + ' session ' + a.sessionId); save(); return send(res, 201, a);
      }
    }
    // --- ASSESSMENTS + PROGRESS: WSD-FR-012/013/014 ---
    if (pathName === '/api/assessments') {
      if (!user) return send(res, 401, { error: 'Login required' });
      if (method === 'GET') {
        if (user.role === 'learner') { const ln = DB.learners.find(x => x.email === user.email); return send(res, 200, DB.assessments.filter(x => x.learnerId === (ln ? ln.id : '__none'))); }
        if (!need(res, user, ['platform_admin', 'org_admin', 'coordinator', 'manager', 'facilitator', 'assessor'])) return;
        return send(res, 200, scope(user, DB.assessments));
      }
      if (method === 'POST') {
        if (!need(res, user, ['assessor', 'coordinator', 'org_admin'])) return;
        if (data.score === undefined || data.score < 0 || data.score > 100) return send(res, 400, { error: 'Score must be 0-100' });
        if (!['Pass', 'Fail', 'Competent', 'Not Yet Competent'].includes(data.result)) return send(res, 400, { error: 'Result must be Pass / Fail / Competent / Not Yet Competent' });
        const a = { id: uid('as'), orgId: user.role === 'platform_admin' ? (data.orgId || 'org1') : user.orgId, learnerId: data.learnerId, programmeId: data.programmeId, score: Number(data.score), result: data.result, feedback: data.feedback || '', assessor: user.username, at: new Date().toISOString() };
        DB.assessments.push(a); audit(user, 'ASSESSMENT', a.learnerId + ' ' + a.result + ' ' + a.score); save(); return send(res, 201, a);
      }
    }
    if (pathName === '/api/progress') {
      if (!need(res, user, ['platform_admin', 'org_admin', 'coordinator', 'manager', 'learner', 'facilitator', 'assessor'])) return;
      const list = scope(user, DB.enrolments).map(e => ({ ...e, ...progressFor(e.learnerId, e.programmeId) }));
      if (user.role === 'learner') { const ln = DB.learners.find(x => x.email === user.email); return send(res, 200, list.filter(x => x.learnerId === (ln ? ln.id : '__none'))); }
      return send(res, 200, list);
    }
    // --- REPORTS: WSD-FR-015/016 ---
    if (pathName === '/api/reports') {
      if (!need(res, user, ['platform_admin', 'org_admin', 'manager', 'coordinator'])) return;
      const att = scope(user, DB.attendance);
      const pres = att.filter(x => x.status === 'Present').length;
      return send(res, 200, { learners: scope(user, DB.learners).length, enrolments: scope(user, DB.enrolments).length, attendanceRecords: att.length, attendanceRate: att.length ? Math.round(pres / att.length * 100) : 0, certificates: scope(user, DB.certificates).length });
    }
    if (pathName === '/api/reports/csv') {
      if (!need(res, user, ['platform_admin', 'org_admin', 'manager', 'coordinator'])) return;
      const rows = [['Learner','Programme','Status','Progress']];
      scope(user, DB.enrolments).forEach(e => {
        const l = DB.learners.find(x => x.id === e.learnerId); const p = DB.programmes.find(x => x.id === e.programmeId);
        const pr = progressFor(e.learnerId, e.programmeId);
        rows.push([(l ? l.name : ''), (p ? p.title : ''), e.status, pr.progress + '%']);
      });
      res.writeHead(200, { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename=workskills-report.csv' });
      return res.end(rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n'));
    }
    // --- CERTIFICATES: WSD-FR-017 - INTERNAL ONLY, IMMUTABLE ---
    if (pathName === '/api/certificates') {
      if (!user) return send(res, 401, { error: 'Login required' });
      if (method === 'GET') {
        if (user.role === 'learner') { const ln = DB.learners.find(x => x.email === user.email); return send(res, 200, DB.certificates.filter(x => x.learnerId === (ln ? ln.id : '__none'))); }
        return send(res, 200, scope(user, DB.certificates));
      }
      if (method === 'POST') {
        if (!need(res, user, ['platform_admin', 'org_admin', 'coordinator'])) return;
        const enr = DB.enrolments.find(x => x.id === data.enrolmentId);
        if (!enr || !tenantOk(user, enr)) return deny(res);
        const passed = DB.assessments.find(x => x.learnerId === enr.learnerId && x.programmeId === enr.programmeId && (x.result === 'Pass' || x.result === 'Competent'));
        const attCount = DB.attendance.filter(x => x.learnerId === enr.learnerId && x.status === 'Present').length;
        if (!passed) return send(res, 400, { error: 'Not eligible: No Pass / Competent assessment found' });
        if (attCount < 1) return send(res, 400, { error: 'Not eligible: No approved attendance found' });
        if (DB.certificates.find(x => x.enrolmentId === enr.id)) return send(res, 409, { error: 'Certificate already issued - records are immutable' });
        const c = { id: uid('c'), orgId: enr.orgId, enrolmentId: enr.id, learnerId: enr.learnerId, programmeId: enr.programmeId, issuedAt: new Date().toISOString(), type: 'INTERNAL COMPLETION RECORD - NOT EXTERNALLY ACCREDITED' };
        DB.certificates.push(c); audit(user, 'ISSUE_CERTIFICATE', c.id); save(); return send(res, 201, c);
      }
    }
    if (pathName === '/api/audit') {
      if (!need(res, user, ['platform_admin', 'org_admin', 'manager'])) return;
      return send(res, 200, scope(user, DB.audit).slice(-100).reverse());
    }

    // --- STATIC FRONTEND ---
    let file = pathName === '/' ? '/index.html' : pathName;
    const full = path.join(__dirname, 'public', file);
    if (!full.startsWith(path.join(__dirname, 'public'))) return send(res, 403, { error: 'Forbidden' });
    fs.readFile(full, (err, content) => {
      if (err) return send(res, 404, { error: 'Not found' });
      const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
      res.writeHead(200, { 'Content-Type': types[path.extname(full)] || 'text/plain' });
      res.end(content);
    });
  });
});
server.listen(PORT, () => console.log('WorkSkills v2 running on ' + PORT));