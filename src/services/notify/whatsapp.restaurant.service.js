import axios from 'axios';

const WA_TOKEN    = process.env.WA_TOKEN;
const WA_PHONE_ID = process.env.WA_PHONE_ID;
const WA_TEMPLATE = process.env.WA_TEMPLATE || 'buffetmodelopt'; // interno
const WA_LANG     = process.env.WA_LANG || 'pt_BR';
const DEBUG_WA    = String(process.env.DEBUG_WA || '1') === '1';

function sanitizeParam(str) {
  const s = String(str ?? '')
    .replace(/[\n\r\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return s.length ? s : '-';
}

function safeJsonParse(maybeJson) {
  if (!maybeJson) return null;
  if (typeof maybeJson === 'object') return maybeJson;
  try { return JSON.parse(maybeJson); } catch { return null; }
}

/** Formata itens numa linha; trata kits via opcoes_json (prioriza json.bolo.descricao) */
function formatItemsOneLineWithKits(itens = []) {
  if (!Array.isArray(itens) || itens.length === 0) return '-';

  const grupos = {};
  const kits   = [];

  for (const it of itens) {
    const itemType = (it?.item_type || it?.produto_tipo || '').toLowerCase();
    const nome     = it?.produto_descricao || it?.descricao || it?.item?.descricao || 'Item';
    const qtd      = Number(it?.quantidade || 0);
    const tipo     = (it?.produto_tipo || it?.item_type || 'itens').toLowerCase();

    if (itemType === 'kit') {
      const json = safeJsonParse(it?.opcoes_json) || {};
      const parts = [];

      if (json?.bolo) {
        if (typeof json.bolo === 'string') {
          parts.push(`Bolo ${json.bolo.toUpperCase()}`);
        } else {
          const sabor = (json.bolo.sabor || '').toUpperCase();
          const desc  = (json.bolo.descricao || '').trim();
          parts.push(`Bolo ${sabor}${desc ? ` - ${desc}` : ''}`);
        }
      }

      if (Array.isArray(json?.salgados) && json.salgados.length) {
        const s = json.salgados.map(x =>
          `${String(x.sabor || '').toLowerCase()} (${Number(x.quantidade || 0)})`
        ).join(', ');
        if (s) parts.push(`Salgados: ${s}`);
      }

      if (Array.isArray(json?.doces) && json.doces.length) {
        const d = json.doces.map(x =>
          `${String(x.sabor || '').toLowerCase()} (${Number(x.quantidade || 0)})`
        ).join(', ');
        if (d) parts.push(`Doces: ${d}`);
      }

      const kitLine = parts.length
        ? `kit: ${parts.join('; ')}`
        : `kit: ${nome.toUpperCase()} (${qtd})`;

      kits.push(kitLine);
    } else {
      if (!grupos[tipo]) grupos[tipo] = [];
      grupos[tipo].push(`${nome.toUpperCase()} (${qtd})`);
    }
  }

  const gruposLine = Object.entries(grupos).map(([tipo, arr]) => `${tipo}: ${arr.join(', ')}`);
  let line = [...kits, ...gruposLine].filter(Boolean).join(' | ');
  if (!line) line = '-';
  if (line.length > 1000) line = line.slice(0, 997) + '...';
  return sanitizeParam(line);
}

/** Formata uma data em pt-BR */
function formatDateBR(value) {
  if (!value) return '-';

  if (typeof value === 'string') value = value.trim();
  if (!value) return '-';

  if (value === '0000-00-00' || value === '0000/00/00') return '-';

  let d = null;

  if (value instanceof Date) {
    d = value;
  } else if (typeof value === 'number') {
    d = new Date(value);
  } else if (typeof value === 'string') {
    let m = value.match(/^(\d{4})[-\/](\d{2})[-\/](\d{2})$/);
    if (m) {
      d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    } else {
      m = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (m) {
        d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
      } else {
        m = value.match(/^(\d{4})(\d{2})(\d{2})$/);
        if (m) {
          d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        } else {
          d = new Date(value);
        }
      }
    }
  }

  if (!d || isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

/** Monta o {{3}} com todos os dados (inclui Endereço quando entrega=1) */
export function buildOrderDetailsFlat(pedido = {}, itens = []) {
  const nome      = sanitizeParam([pedido?.nome, pedido?.sobrenome].filter(Boolean).join(' ') || '-');
  const tel       = sanitizeParam(pedido?.telefone || '-');
  const email     = sanitizeParam(pedido?.email || '-');
  const isEntrega = Number(pedido?.entrega) === 1;
  const tipo      = isEntrega ? 'Entrega' : 'Retirada';

  const rawDate   = pedido?.data_entrega ?? pedido?.dataEntrega ?? pedido?.data ?? pedido?.data_retirada ?? null;

  if (DEBUG_WA) {
    console.log('[WA][REST] data_entrega (raw) =>', rawDate, 'typeof:', typeof rawDate);
  }

  const dataStr   = sanitizeParam(formatDateBR(rawDate));
  const horario   = sanitizeParam(pedido?.horario_entrega ?? pedido?.horario ?? '-');

  const enderecoPart = isEntrega && pedido?.endereco
    ? ` | Endereço: ${sanitizeParam(pedido.endereco)}`
    : '';

  const itensLine = formatItemsOneLineWithKits(itens);

  let line = `Cliente: ${nome} | Tel: ${tel} | Email: ${email} | Tipo: ${tipo}${enderecoPart} | Data: ${dataStr} | Horário: ${horario} | Itens: ${itensLine}`;

  if (line.length > 1000) line = line.slice(0, 997) + '...';
  return sanitizeParam(line);
}

/** Envio de template para RESTAURANTE (WA_TO) */
async function waSendTemplateRestaurant({ to, template = WA_TEMPLATE, lang = WA_LANG, params = [] }) {
  if (!WA_PHONE_ID || !WA_TOKEN) throw new Error('WA_PHONE_ID/WA_TOKEN ausentes no .env');

  const safeParams = params.map(sanitizeParam);
  const payload = {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: template,
      language: { code: lang },
      components: [
        { type: 'body', parameters: safeParams.map(text => ({ type: 'text', text })) }
      ]
    }
  };

  const url = `https://graph.facebook.com/v22.0/${WA_PHONE_ID}/messages`;

  if (DEBUG_WA) {
    console.log('[WA][REST] to =>', to);
    console.log('[WA][REST] template =>', template, '| lang =>', lang);
    console.log('[WA][REST] params =>', safeParams);
    console.log('[WA][REST] endpoint =>', url);
  }

  const { data } = await axios.post(url, payload, {
    headers: {
      Authorization: `Bearer ${WA_TOKEN}`,
      'Content-Type': 'application/json'
    }
  });
  return data;
}

/** ENVIO PARA O RESTAURANTE – todos os detalhes (interno) */
export async function notifyOrderPaidRestaurant({ pedido, itens }) {
  const toList = (process.env.WA_TO || '').split(',').map(t => t.trim()).filter(Boolean);
  if (!toList.length) throw new Error('WA_TO ausente no .env');

  const idStr    = sanitizeParam(pedido?.id ?? '-');
  const totalBRL = sanitizeParam(`R$ ${Number(pedido?.total || 0).toFixed(2)}`);
  const details  = buildOrderDetailsFlat(pedido, itens);
  const params   = [idStr, totalBRL, details]; // {{1}} id, {{2}} total, {{3}} detalhes

  if (DEBUG_WA) {
    console.log('[WA][REST] buffetmodelopt params =>', params);
    console.log('[WA][REST] detalhes (string) =>', details);
  }

  const results = await Promise.allSettled(
    toList.map(to =>
      waSendTemplateRestaurant({ to, template: WA_TEMPLATE, lang: WA_LANG, params })
    )
  );

  results.forEach((res, i) => {
    const to = toList[i];
    if (res.status === 'fulfilled') {
      console.log(`[WA][REST] Enviado com sucesso para ${to}`, res.value);
    } else {
      console.error(`[WA][REST] Falha ao enviar para ${to}`, res.reason?.response?.data || res.reason);
    }
  });

  return results;
}

/** Compatibilidade com nome antigo */
export async function notifyOrderPaidInternal(args) {
  return notifyOrderPaidRestaurant(args);
}
