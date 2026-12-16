import CheckoutButton from './CheckoutButton';

// Convert the displayed menu price into a number for cart totals.
// Complimentary/free items count as $0. For prices with multiple amounts
// (for example "$9.99/$18.99"), this keeps the same first-price behavior
// as the previous Cart.jsx until menu variants are handled separately.
const getItemUnitPrice = (price) => {
  if (typeof price === 'number' && Number.isFinite(price)) return price;

  const priceText = String(price ?? '').trim();
  if (!priceText || /complimentary|^free$/i.test(priceText)) return 0;

  const match = priceText.replace(/,/g, '').match(/\d+(?:\.\d{1,2})?/);
  return match ? Number(match[0]) : 0;
};

const Cart = ({ cartItems, setCartItems }) => {
  const increment = (title) => {
    setCartItems(prev =>
      prev.map(item =>
        item.title === title
          ? { ...item, quantity: item.quantity + 1 }
          : item
      )
    );
  };

  const decrement = (title) => {
    setCartItems(prev =>
      prev.map(item =>
        item.title === title
          ? { ...item, quantity: item.quantity > 1 ? item.quantity - 1 : 1 }
          : item
      )
    );
  };

  const removeItem = (title) => {
    setCartItems(prev => prev.filter(item => item.title !== title));
  };

  const totalPrice = cartItems
    .reduce((sum, item) => {
      const price = getItemUnitPrice(item.price);
      const quantity = Number(item.quantity) || 0;
      return sum + price * quantity;
    }, 0)
    .toFixed(2);

  return (
    <div className="cart-container mt-5 container">
      <h4>Your Cart</h4>

      {cartItems.length === 0 ? (
        <p>No items in cart.</p>
      ) : (
        <div className="list-group">
          {cartItems.map(item => (
            <div className="list-group-item" key={item.title}>
              <div className="row align-items-center">
                <div className="col-md-6 col-sm-12 mb-2 mb-md-0">
                  <strong className="d-block text-wrap">{item.title}</strong>
                  <small>{item.price} × {item.quantity}</small>
                </div>

                <div className="col-md-6 col-sm-12 text-md-end">
                  <div className="btn-group" role="group">
                    <button
                      className="btn btn-sm btn-secondary"
                      onClick={() => decrement(item.title)}
                      aria-label={`Decrease ${item.title} quantity`}
                    >
                      -
                    </button>
                    <button
                      className="btn btn-sm btn-secondary"
                      onClick={() => increment(item.title)}
                      aria-label={`Increase ${item.title} quantity`}
                    >
                      +
                    </button>
                    <button
                      className="btn btn-sm btn-danger"
                      onClick={() => removeItem(item.title)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 text-end">
        <h5>Total: ${totalPrice}</h5>
        {cartItems.length > 0 && (
          // Pass complete cart objects unchanged, including cloverItemId.
          <CheckoutButton
  cartItems={cartItems}
  onCheckoutComplete={() => {
    window.location.href = "/thank-you.html";
  }}
/>
        )}
      </div>
    </div>
  );
};

export default Cart;
