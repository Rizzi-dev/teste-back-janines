import axios from 'axios';

const WA_TOKEN    = process.env.WA_TOKEN;
const WA_PHONE_ID = process.env.WA_PHONE_ID;
const WA_LANG     = process.env.WA_LANG || 'pt_BR';
const DEBUG_WA    = String(process.env.DEBUG_WA || '1') === '1';

const WA_TEMPLATE_CUSTOMER = process.env.WA_TEMPLATE_CUSTOMER || 'model';
const BUFFET_NAME          = process.env.BUFFET_NAME || "Janine's Buffet";

function sanitizeParam(str) {
  const s = String(str ?? '')
    .replace(/[\n\r\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return s.length ? s : '-';
}

/** envio genérico de template (cliente, model) */
async function waSendTemplateCustomer({ to, template = WA_TEMPLATE_CUSTOMER, lang = WA_LANG, params = [] }) {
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
    console.log('[WA][CLIENTE] to =>', to);
    console.log('[WA][CLIENTE] template =>', template, '| lang =>', lang);
    console.log('[WA][CLIENTE] params =>', safeParams);
    console.log('[WA][CLIENTE] endpoint =>', url);
  }

  const { data } = await axios.post(url, payload, {
    headers: {
      Authorization: `Bearer ${WA_TOKEN}`,
      'Content-Type': 'application/json'
    }
  });
  return data;
}

/**
 * ENVIO PARA O CLIENTE – template "model"
 *
 * Olá, {{1}}.
 * A tua encomenda {{2}} foi feita com sucesso com a {{3}} e está a ser processada.
 *
 * {{1}} => nome do cliente
 * {{2}} => número/id do pedido
 * {{3}} => nome do buffet
 */
export async function notifyOrderPaidCustomer({ pedido }) {
  let to = String(pedido?.telefone || '').replace(/\D/g, '');

  if (!to) {
    console.error('[WA][CLIENTE] Telefone do cliente ausente, não foi possível enviar mensagem');
    return;
  }

  // Se vier só DDD+numero (ex: 41999999999), força 55
  if (to.length === 11 && !to.startsWith('55')) {
    to = '55' + to;
  }

  const nomeCliente = sanitizeParam(
    [pedido?.nome, pedido?.sobrenome].filter(Boolean).join(' ') || 'cliente'
  );
  const numeroPedido = sanitizeParam(`#${pedido?.id ?? '-'}`);
  const nomeBuffet   = sanitizeParam(BUFFET_NAME);

  const params = [nomeCliente, numeroPedido, nomeBuffet];

  if (DEBUG_WA) {
    console.log('[WA][CLIENTE] params =>', params);
  }

  try {
    const res = await waSendTemplateCustomer({
      to,
      template: WA_TEMPLATE_CUSTOMER,
      lang: WA_LANG,
      params,
    });

    console.log('[WA][CLIENTE] Enviado com sucesso para', to, res);
    return res;
  } catch (err) {
    console.error(
      '[WA][CLIENTE] Falha ao enviar para',
      to,
      err?.response?.data || err
    );
    throw err;
  }
}
