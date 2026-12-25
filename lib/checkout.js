async function requestOrderPrint(orderId) {
  const { CLOVER_ENV, CLOVER_MERCHANT_ID, CLOVER_BUSINESS_TOKEN } = process.env;
  if (!CLOVER_MERCHANT_ID || !CLOVER_BUSINESS_TOKEN || !['sandbox', 'production'].includes(CLOVER_ENV)) {
    console.error('Clover printing configuration incomplete', { orderId });
    return;
  }
  const host = CLOVER_ENV === 'sandbox' ? 'https://apisandbox.dev.clover.com' : 'https://api.clover.com';
  const merchant = encodeURIComponent(CLOVER_MERCHANT_ID);
  try {
    const response = await fetch(`${host}/v3/merchants/${merchant}/print_event`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + CLOVER_BUSINESS_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderRef: { id: orderId } }),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) {
      console.error('Clover print request failed', { orderId, status: response.status });
      return;
    }
    const event = await response.json();
    if (!event.id || event.state === 'FAILED') {
      console.error('Clover print event failed', { orderId, eventId: event.id });
      return;
    }
    console.info('Clover print event', { orderId, eventId: event.id, state: event.state });
  } catch {
    // A timeout can occur after Clover accepted the job. Retrying could print twice.
    console.error('Clover print status unknown', { orderId });
  }
}

export async function checkout(req, res) {
  const { cartItems, amount, token, email, customerName, phone, address, orderType, notes } = req.body || {};
  if (!token || !email || !Array.isArray(cartItems) || !cartItems.length || cartItems.length > 25) {
    return res.status(400).json({ error: 'Checkout requires a card, email, and 1 to 25 cart lines.' });
  }

  const items = [];
  let total = 0;
  for (const item of cartItems) {
    if (!item || typeof item.title !== 'string' || !item.title.trim() ||
        !Number.isFinite(item.price) || item.price < 0 ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1) {
      return res.status(400).json({ error: 'Invalid cart item.' });
    }
    const cents = Math.round(item.price * 100);
    items.push({ type: 'sku', currency: 'usd', description: item.title, amount: cents, quantity: item.quantity });
    total += cents * item.quantity;
  }
  if (!Number.isSafeInteger(total) || total <= 0 || total !== Math.round(amount * 100)) {
    return res.status(400).json({ error: 'Cart total does not match the checkout amount.' });
  }

  const base = process.env.CLOVER_ENV === 'sandbox' ? 'https://scl-sandbox.dev.clover.com' : 'https://scl.clover.com';
  async function post(path, body) {
    const response = await fetch(base + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.CLOVER_PRIVATE_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    return { ok: response.ok, data, status: response.status };
  }

  let payingOrder;
  try {
    const order = await post('/v1/orders', { currency: 'usd', email, items });
    if (!order.ok) {
      console.error('Clover order creation rejected', { status: order.status });
      return res.status(502).json({ error: 'Clover rejected order creation (HTTP ' + order.status + '). No payment was submitted.' });
    }
    if (!order.data?.id || !Number.isSafeInteger(order.data.amount)) {
      console.error('Clover order response missing ID or amount', { status: order.status });
      return res.status(502).json({ error: 'Clover returned incomplete order details. No payment was submitted.' });
    }
    if (order.data.amount !== total) {
      console.error('Clover order total mismatch', { checkoutCents: total, cloverCents: order.data.amount });
      return res.status(502).json({ error: 'Clover’s order total differs from checkout. No payment was submitted.' });
    }
    payingOrder = order.data.id;
    const payment = await post('/v1/orders/' + encodeURIComponent(payingOrder) + '/pay', { source: token, ecomind: 'ecom' });
    if (!payment.ok && payment.status === 402) {
      return res.status(402).json({ error: 'Payment declined.' });
    }
    const paid = payment.data;
    if (!payment.ok || paid.id !== payingOrder || paid.status !== 'paid' || !paid.charge || paid.amount_paid !== total) {
      throw new Error('Payment unconfirmed');
    }
    if (process.env.CLOVER_AUTO_PRINT === 'true') {
      await requestOrderPrint(paid.id);
    }
    return res.status(200).json({ success: true, orderId: paid.id, chargeId: paid.charge, status: paid.status,
      amount: paid.amount_paid, order: { customerName, phone, address, orderType, notes, email } });
  } catch {
    return res.status(502).json({ error: payingOrder
      ? 'Payment status is uncertain. Contact the restaurant with order ' + payingOrder + ' before paying again.'
      : 'Could not create the order. No payment was submitted.' });
  }
}
