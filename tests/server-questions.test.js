const test = require('node:test');
const assert = require('node:assert/strict');
const {normalizeQuestion,oneEdit,answer} = require('../utils/assistant/server-questions');
test('abreviaturas y acentos',()=>assert.equal(normalizeQuestion('¿Kuantos mienbros ay aki?'),'cuantos miembros hay aqui'));
test('transposiciones',()=>assert.equal(normalizeQuestion('disocrd'),'discord'));
test('distancia conservadora',()=>{assert.equal(oneEdit('discord','disocrd'),true);assert.equal(oneEdit('discord','banana'),false);});
test('sin servidor no inventa datos',()=>assert.equal(answer({},'cuantos miembros hay',{}),null));
test('no interpreta orden de moderacion como consulta',()=>assert.equal(answer({},'banea a Pedro',{}),null));
