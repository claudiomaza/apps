'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

// Pantallas clave de MGD como tarjetas apiladas en mobile (<=760px):
// la clase table-cards va en <table>, desktop conserva la tabla.
const KEY_TABLES = [
  'grade-entry-list',       // Notas del grupo
  'attendance-list',        // Asistencia
  'teacher-list',           // Fichas docentes
  'class-schedule-list',    // Horarios de clase
  'teacher-assignment-list',// Asignaciones docente<->clase
  'assessment-cards',       // Evaluaciones
  'trash-records',          // Papelera
  'student-gradebook-rows', // Libreta individual (dialogo)
  'student-records-rows',   // Historial del estudiante (dialogo)
];
for (const id of KEY_TABLES) {
  const re = new RegExp('<table class="admin-table[^"]*table-cards[^"]*"><thead>[\\s\\S]{0,600}<tbody[^>]*id="' + id + '"');
  assert.match(html, re, id + ' debe estar en una tabla .table-cards');
}
// Excepciones deliberadas: grillas (matriz y tablero) NO van como tarjetas.
for (const id of ['schedule-board-body']) {
  const re = new RegExp('<table class="[^"]*table-cards[^"]*">[\\s\\S]{0,300}<tbody[^>]*id="' + id + '"');
  assert.doesNotMatch(html, re, id + ' es grilla: no debe ser tarjeta');
}
assert.match(css, /@media\(max-width:760px\)\{[\s\S]*?\.table-cards tbody tr\{[^}]*padding:[^}]*\}/, 'tarjetas mobile: padding de tarjeta');
assert.match(css, /\.att-cards input\[type=checkbox\]\{width:26px/, 'checkbox de asistencia usable en tarjeta');
console.log('PASS: MGD key screens as stacked cards on mobile');
