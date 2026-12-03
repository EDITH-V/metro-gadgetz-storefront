import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CommerceClient } from '@commerce/sdk';
import {
  CommerceApiError,
  formatMoney,
  type AddressInput,
  type CartDTO,
  type OrderDTO,
  type PaymentAttemptDTO,
  type ProductDTO,
  type StorefrontPublicDTO,
} from '@commerce/shared';

gsap.registerPlugin(ScrollTrigger);

const STOREFRONT_KEY =
  import.meta.env.VITE_STOREFRONT_KEY || 'sf_live_apple_accessories_01';
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

const METRO_BRAND = {
  name: 'Metro Gadgetz',
  tagline: 'The Apple Expert',
  since: '2021',
  followers: '91.7K',
  instagram: 'https://www.instagram.com/metro._.gadgetz/',
  accessoriesIg: 'https://www.instagram.com/metro__accessories/',
  dm: 'https://ig.me/m/metro._.gadgetz',
  maps: 'https://maps.app.goo.gl/W2UT3ECvQNFtrSKa9',
  address:
    'No. C-10, 1/24, 3rd Cross Rd, Thillai Nagar, Tennur, Tiruchirappalli, Tamil Nadu 620018',
  hours: 'Open daily · till 10 PM',
  phones: [
    { label: 'Sales', display: '93630 55794', tel: '+919363055794' },
    { label: 'Store', display: '70100 92182', tel: '+917010092182' },
  ],
  rating: '4.8 ★',
  ratingNote: 'Google Maps · 12 reviews',
  marquees: [
    'iPhone · New & Pre-Owned',
    'MagSafe Cases',
    '240W USB-C Cables',
    'Apple Watch Bands',
    'AirPods Pro Cases',
    'GaN Chargers',
    '@metro__accessories',
    'Thillai Nagar · Trichy',
  ],
};

export function App() {
  const sdk = useMemo(
    () =>
      new CommerceClient({
        baseUrl: API_BASE_URL,
        storefrontKey: STOREFRONT_KEY,
      }),
    []
  );

  const heroRef = useRef<HTMLElement | null>(null);
  const catalogGridRef = useRef<HTMLDivElement | null>(null);
  const bagDialogRef = useRef<HTMLDialogElement | null>(null);
  const checkoutDialogRef = useRef<HTMLDialogElement | null>(null);

  const [storefront, setStorefront] = useState<StorefrontPublicDTO | null>(null);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [cart, setCart] = useState<CartDTO | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Checkout & Order state
  const [fulfillmentMode, setFulfillmentMode] = useState<'delivery' | 'pickup'>('delivery');
  const [address, setAddress] = useState<AddressInput>({
    fullName: '',
    phone: '',
    email: '',
    line1: '',
    city: 'Tiruchirappalli',
    state: 'Tamil Nadu',
    postalCode: '620018',
    country: 'IN',
  });
  const [paymentAttempt, setPaymentAttempt] = useState<PaymentAttemptDTO | null>(null);
  const [completedOrder, setCompletedOrder] = useState<OrderDTO | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // GSAP Hero Entrance & Ambient Glow
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !heroRef.current) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
      tl.from('.hero__meta .pill', {
        y: 16,
        opacity: 0,
        duration: 0.6,
        stagger: 0.08,
      })
        .from(
          '.hero__word',
          {
            yPercent: 110,
            opacity: 0,
            duration: 0.9,
            stagger: 0.1,
          },
          '-=0.35'
        )
        .from(
          '.hero__sub, .hero__cta-row',
          {
            y: 22,
            opacity: 0,
            duration: 0.7,
            stagger: 0.1,
          },
          '-=0.5'
        )
        .from(
          '.showcase-chip',
          {
            y: 24,
            opacity: 0,
            duration: 0.65,
            stagger: 0.09,
          },
          '-=0.55'
        );

      gsap.to('.hero__glow', {
        scale: 1.08,
        opacity: 0.9,
        duration: 4.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, heroRef);

    return () => ctx.revert();
  }, []);

  // GSAP Product Card Reveal
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || loading || products.length === 0 || !catalogGridRef.current) return;

    const ctx = gsap.context(() => {
      gsap.from('.card', {
        y: 26,
        opacity: 0,
        duration: 0.55,
        stagger: 0.06,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    }, catalogGridRef);

    return () => ctx.revert();
  }, [loading, products]);

  // Load storefront config + initial products + restore cart
  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const [sf, prodRes] = await Promise.all([sdk.getStorefront(), sdk.listProducts()]);
        setStorefront(sf);
        setProducts(prodRes.items);

        const defaults: Record<string, string> = {};
        for (const p of prodRes.items) {
          if (p.variants[0]) defaults[p.id] = p.variants[0].id;
        }
        setSelectedVariants(defaults);

        const savedCartId = localStorage.getItem('commerce_cart_id');
        if (savedCartId) {
          try {
            const existing = await sdk.getCart(savedCartId);
            setCart(existing);
          } catch {
            localStorage.removeItem('commerce_cart_id');
          }
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load storefront.');
      } finally {
        setLoading(false);
      }
    })();
  }, [sdk]);

  // Filter products when category or search changes
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const res = await sdk.listProducts({
          category: selectedCategory === 'All' ? undefined : selectedCategory,
          q: search.trim() || undefined,
        });
        setProducts(res.items);
      } catch (err) {
        console.error(err);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [sdk, selectedCategory, search]);

  function openBag() {
    bagDialogRef.current?.showModal();
  }

  function closeBag() {
    bagDialogRef.current?.close();
  }

  function openCheckout() {
    closeBag();
    setCompletedOrder(null);
    setPaymentAttempt(null);
    checkoutDialogRef.current?.showModal();
  }

  function closeCheckout() {
    checkoutDialogRef.current?.close();
  }

  async function ensureCart(): Promise<CartDTO> {
    if (cart) return cart;
    const created = await sdk.createCart();
    localStorage.setItem('commerce_cart_id', created.id);
    setCart(created);
    return created;
  }

  async function handleAddToBag(variantId: string) {
    try {
      setErrorMsg(null);
      const activeCart = await ensureCart();
      const existingQty = activeCart.items.find((i) => i.variantId === variantId)?.quantity ?? 0;
      const updated = await sdk.setCartItem(
        activeCart.id,
        variantId,
        existingQty + 1,
        activeCart.version
      );
      setCart(updated);
      openBag();
    } catch (err) {
      setErrorMsg(err instanceof CommerceApiError ? err.message : 'Could not update bag.');
    }
  }

  async function handleUpdateQty(variantId: string, quantity: number) {
    if (!cart) return;
    try {
      setErrorMsg(null);
      const updated = await sdk.setCartItem(cart.id, variantId, quantity, cart.version);
      if (appliedPromo && updated.items.length > 0) {
        const withPromo = await sdk.getCart(updated.id, appliedPromo);
        setCart(withPromo);
      } else {
        setCart(updated);
      }
    } catch (err) {
      setErrorMsg(err instanceof CommerceApiError ? err.message : 'Failed to update quantity.');
    }
  }

  async function handleApplyPromo() {
    if (!cart) return;
    try {
      setErrorMsg(null);
      const updated = await sdk.getCart(cart.id, promoCode.trim() || undefined);
      setCart(updated);
      setAppliedPromo(promoCode.trim() || undefined);
    } catch (err) {
      setErrorMsg(err instanceof CommerceApiError ? err.message : 'Invalid promo code.');
    }
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!cart) return;
    try {
      setSubmitting(true);
      setErrorMsg(null);
      const checkout = await sdk.createCheckout({
        cartId: cart.id,
        fulfillmentMode,
        address,
        promoCode: appliedPromo,
        expectedGrandTotalMinor: cart.quote?.grandTotalMinor,
      });
      const payment = await sdk.initiatePayment(checkout.checkoutId);
      setPaymentAttempt(payment);
    } catch (err) {
      setErrorMsg(err instanceof CommerceApiError ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSimulateGateway(outcome: 'payment.captured' | 'payment.failed') {
    if (!paymentAttempt) return;
    try {
      setSubmitting(true);
      setErrorMsg(null);
      await sdk.simulateSandboxPayment(
        paymentAttempt.provider,
        paymentAttempt.providerReference,
        outcome
      );
      const order = await sdk.getOrder(paymentAttempt.orderId);
      setCompletedOrder(order);
      setPaymentAttempt(null);
      setCart(null);
      localStorage.removeItem('commerce_cart_id');
      const refreshed = await sdk.listProducts({
        category: selectedCategory === 'All' ? undefined : selectedCategory,
      });
      setProducts(refreshed.items);
    } catch (err) {
      setErrorMsg(err instanceof CommerceApiError ? err.message : 'Payment confirmation failed.');
    } finally {
      setSubmitting(false);
    }
  }

  const totalBagCount = cart?.items.reduce((acc, i) => acc + i.quantity, 0) ?? 0;

  return (
    <div>
      {/* Sticky Dark Topbar */}
      <header className="topbar">
        <div className="topbar-inner">
          <a href="#top" className="brand" aria-label="Metro Gadgetz Home">
            <span className="dot" />
            <span>
              Metro<b>Gadgetz</b>
            </span>
          </a>

          <nav className="nav-links" aria-label="Primary">
            <a href="#catalog">Accessories</a>
            <a href="#visit">Thillai Nagar Store</a>
            <a href={METRO_BRAND.instagram} target="_blank" rel="noopener noreferrer">
              @metro._.gadgetz
            </a>
          </nav>

          <div className="topbar-actions">
            <input
              className="search-input"
              type="search"
              aria-label="Search accessories"
              placeholder="Search MagSafe, USB-C, Watch..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="button" className="btn btn-lime" onClick={openBag}>
              Bag ({totalBagCount})
            </button>
          </div>
        </div>
      </header>

      {/* GSAP Animated Hero Section */}
      <section className="hero" id="top" ref={heroRef}>
        <div className="hero__glow" aria-hidden="true" />
        <div className="hero__inner">
          <div className="hero__meta">
            <span className="pill">
              <i className="dot" /> Trichy · Since {METRO_BRAND.since}
            </span>
            <span className="pill">
              <strong>@metro._.gadgetz</strong> · {METRO_BRAND.followers}
            </span>
            <span className="pill">
              <strong>{METRO_BRAND.rating}</strong> · {METRO_BRAND.ratingNote}
            </span>
            <span className="pill">{METRO_BRAND.hours}</span>
          </div>

          <h1 className="hero__title">
            <span className="hero__line">
              <span className="hero__word">Metro</span>
            </span>
            <span className="hero__line">
              <span className="hero__word">Gadgetz</span>
              <em className="serif hero__word">The Apple Expert</em>
            </span>
          </h1>

          <div className="hero__grid">
            <div>
              <p className="hero__sub">
                From <strong>MagSafe silicone &amp; clear cases</strong> to{' '}
                <strong>240W braided USB-C cables</strong>, GaN chargers, AirPods leather &amp;
                Titanium Watch bands — order genuine Apple accessories online or pick up at our
                Thillai Nagar flagship.
              </p>
              <div className="hero__cta-row">
                <a href="#catalog" className="btn btn-lime">
                  Shop Accessories ↓
                </a>
                <a
                  href={METRO_BRAND.accessoriesIg}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost"
                >
                  @metro__accessories ↗
                </a>
                <a href={`tel:${METRO_BRAND.phones[0].tel}`} className="btn btn-ghost">
                  Call {METRO_BRAND.phones[0].display}
                </a>
              </div>
            </div>

            <div className="hero__showcase">
              <div className="showcase-chip">
                <span className="showcase-chip__tag">MagSafe</span>
                <span className="showcase-chip__title">Cases &amp; 25W Qi2</span>
                <span className="showcase-chip__meta">iPhone 16 Pro / Pro Max</span>
              </div>
              <div className="showcase-chip">
                <span className="showcase-chip__tag">Power</span>
                <span className="showcase-chip__title">240W USB-C &amp; GaN</span>
                <span className="showcase-chip__meta">MacBook, iPad &amp; iPhone</span>
              </div>
              <div className="showcase-chip">
                <span className="showcase-chip__tag">Wearables</span>
                <span className="showcase-chip__title">Titanium &amp; Leather</span>
                <span className="showcase-chip__meta">Watch Ultra &amp; AirPods Pro</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Scrolling Category Marquee */}
      <div className="marquee" aria-hidden="true">
        <div className="marquee__track">
          {[...METRO_BRAND.marquees, ...METRO_BRAND.marquees].map((item, idx) => (
            <span className="marquee__item" key={idx}>
              <b>◆</b> {item}
            </span>
          ))}
        </div>
      </div>

      {/* Product Selection & Ordering Catalog */}
      <main className="container" id="catalog">
        <div className="section-head">
          <div>
            <span className="eyebrow">01 — Order Accessories</span>
            <h2 className="h2">
              Pick your gear,
              <br />
              <em className="serif">checkout in seconds.</em>
            </h2>
          </div>

          <div className="promo-banner">
            <span>
              Use <code>APPLE10</code> for 10% off above ₹1,500 · Free shipping above{' '}
              <strong>
                {formatMoney(storefront?.commerce.freeShippingThresholdMinor ?? 199900)}
              </strong>
            </span>
          </div>
        </div>

        {errorMsg && <div className="alert alert-error">{errorMsg}</div>}

        <div className="categories" role="tablist" aria-label="Product categories">
          {['All', ...(storefront?.categories ?? [])].map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat}
              className={`cat-pill ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        {loading ? (
          <p style={{ color: 'var(--muted)' }}>Loading Metro Gadgetz catalog from Cloudflare Edge...</p>
        ) : products.length === 0 ? (
          <p style={{ color: 'var(--muted)' }}>No accessories matched your filter.</p>
        ) : (
          <div className="grid" ref={catalogGridRef}>
            {products.map((product) => {
              const activeVarId = selectedVariants[product.id] ?? product.variants[0]?.id;
              const variant =
                product.variants.find((v) => v.id === activeVarId) ?? product.variants[0];
              if (!variant) return null;

              return (
                <article key={product.id} className="card">
                  <div className="card-img-wrap">
                    {product.media[0] && (
                      <img
                        className="card-img"
                        src={product.media[0].url}
                        alt={product.media[0].altText || product.name}
                        loading="lazy"
                      />
                    )}
                    {variant.discountPercent > 0 && (
                      <span className="discount-badge">{variant.discountPercent}% OFF</span>
                    )}
                  </div>

                  <div className="card-body">
                    <div className="card-meta">
                      {product.brand} · {product.category}
                    </div>
                    <h3 className="card-title">{product.name}</h3>
                    <p className="card-desc">{product.description}</p>

                    {product.variants.length > 1 && (
                      <div className="variant-row">
                        {product.variants.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            className={`variant-btn ${v.id === variant.id ? 'selected' : ''}`}
                            onClick={() =>
                              setSelectedVariants((prev) => ({ ...prev, [product.id]: v.id }))
                            }
                          >
                            {v.title}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="price-row">
                      <span className="price-now">
                        {formatMoney(variant.priceMinor, variant.currency)}
                      </span>
                      {variant.listPriceMinor && variant.listPriceMinor > variant.priceMinor && (
                        <span className="price-mrp">
                          {formatMoney(variant.listPriceMinor, variant.currency)}
                        </span>
                      )}
                    </div>

                    <div className={`stock-text ${variant.inStock ? '' : 'out'}`}>
                      {variant.inStock
                        ? `In stock (${variant.availableToPromise} available)`
                        : 'Out of stock'}
                    </div>

                    <button
                      type="button"
                      className="btn btn-lime"
                      disabled={!variant.inStock}
                      onClick={() => handleAddToBag(variant.id)}
                    >
                      {variant.inStock ? 'Add to Bag' : 'Unavailable'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Store & Brand Strip from Metro Gadgetz */}
      <section className="store-strip" id="visit">
        <div className="store-strip__inner">
          <div className="info-card">
            <span className="eyebrow">02 — Flagship Store</span>
            <h3>Thillai Nagar, Trichy</h3>
            <address>{METRO_BRAND.address}</address>
            <p style={{ marginTop: 8 }}>
              <i className="dot" style={{ marginRight: 8 }} />
              {METRO_BRAND.hours}
            </p>
            <a
              className="link-lime"
              href={METRO_BRAND.maps}
              target="_blank"
              rel="noopener noreferrer"
            >
              Get directions on Google Maps ↗
            </a>
          </div>

          <div className="info-card">
            <span className="eyebrow">03 — Talk to Metro</span>
            <h3>Sales &amp; Store Desk</h3>
            <p>
              Sales:{' '}
              <a href={`tel:${METRO_BRAND.phones[0].tel}`} style={{ color: 'var(--ink)' }}>
                {METRO_BRAND.phones[0].display}
              </a>
            </p>
            <p style={{ marginTop: 4 }}>
              Store:{' '}
              <a href={`tel:${METRO_BRAND.phones[1].tel}`} style={{ color: 'var(--ink)' }}>
                {METRO_BRAND.phones[1].display}
              </a>
            </p>
            <a
              className="link-lime"
              href={METRO_BRAND.dm}
              target="_blank"
              rel="noopener noreferrer"
            >
              DM @metro._.gadgetz on Instagram ↗
            </a>
          </div>

          <div className="info-card">
            <span className="eyebrow">04 — Reviews · {METRO_BRAND.rating}</span>
            <h3>Trusted by 91.7K+</h3>
            <p>
              “Little premium in pricing, but quality stuff — trustable seller 👍🏻” —{' '}
              <strong style={{ color: 'var(--ink)' }}>Ashwin K.</strong>
            </p>
            <p style={{ marginTop: 8 }}>
              “I&apos;ve bought my iPhone case — it&apos;s great.” —{' '}
              <strong style={{ color: 'var(--ink)' }}>Sheik D.</strong>
            </p>
          </div>
        </div>
      </section>

      <footer className="footer">
        <span>
          © {new Date().getFullYear()} {METRO_BRAND.name} · {METRO_BRAND.tagline}
        </span>
        <span className="footer__links">
          <a href={METRO_BRAND.instagram} target="_blank" rel="noopener noreferrer">
            @metro._.gadgetz
          </a>
          <a href={METRO_BRAND.accessoriesIg} target="_blank" rel="noopener noreferrer">
            @metro__accessories
          </a>
          <a href={`tel:${METRO_BRAND.phones[0].tel}`}>{METRO_BRAND.phones[0].display}</a>
        </span>
      </footer>

      {/* Native <dialog> Slide-over Bag Drawer */}
      <dialog
        ref={bagDialogRef}
        className="dialog-panel dialog-drawer"
        aria-labelledby="bag-title"
        closedby="any"
        onClick={(e) => {
          if (e.target === bagDialogRef.current) closeBag();
        }}
      >
        <div className="dialog-head">
          <h1 id="bag-title">Your Bag ({totalBagCount})</h1>
          <button type="button" className="btn btn-ghost btn-sm" onClick={closeBag}>
            Close
          </button>
        </div>

        {!cart || cart.items.length === 0 ? (
          <p style={{ color: 'var(--muted)', marginTop: 24 }}>
            Your bag is empty. Pick an Apple accessory to get started.
          </p>
        ) : (
          <>
            <div className="bag-list">
              {cart.items.map((item) => (
                <div key={item.variantId} className="bag-item">
                  <div>
                    <div style={{ fontWeight: 700 }}>{item.productName}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {item.variantTitle} · {formatMoney(item.unitPriceMinor, cart.currency)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Decrease quantity of ${item.productName}`}
                      onClick={() => handleUpdateQty(item.variantId, item.quantity - 1)}
                    >
                      −
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`Increase quantity of ${item.productName}`}
                      onClick={() => handleUpdateQty(item.variantId, item.quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="promo-row">
              <input
                className="input"
                placeholder="Promo code (e.g. APPLE10)"
                aria-label="Promo code"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
              />
              <button type="button" className="btn btn-ghost" onClick={handleApplyPromo}>
                Apply
              </button>
            </div>

            {cart.quote && (
              <div style={{ marginTop: 20 }}>
                <div className="summary-line">
                  <span>Subtotal</span>
                  <span>{formatMoney(cart.quote.lineSubtotalMinor, cart.currency)}</span>
                </div>
                {cart.quote.discountTotalMinor > 0 && (
                  <div className="summary-line" style={{ color: 'var(--success)' }}>
                    <span>Promo ({cart.quote.promoCode})</span>
                    <span>-{formatMoney(cart.quote.discountTotalMinor, cart.currency)}</span>
                  </div>
                )}
                <div className="summary-line">
                  <span>Tax (GST)</span>
                  <span>{formatMoney(cart.quote.taxTotalMinor, cart.currency)}</span>
                </div>
                <div className="summary-line">
                  <span>Shipping</span>
                  <span>
                    {cart.quote.shippingTotalMinor === 0
                      ? 'FREE'
                      : formatMoney(cart.quote.shippingTotalMinor, cart.currency)}
                  </span>
                </div>
                <div className="summary-total">
                  <span>Total</span>
                  <span>{formatMoney(cart.quote.grandTotalMinor, cart.currency)}</span>
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn btn-lime"
              style={{ marginTop: 20, width: '100%' }}
              onClick={openCheckout}
            >
              Proceed to Checkout
            </button>
          </>
        )}
      </dialog>

      {/* Native <dialog> Checkout / Payment / Order Confirmation Modal */}
      <dialog
        ref={checkoutDialogRef}
        className="dialog-panel"
        aria-labelledby="checkout-title"
        closedby="any"
        onClick={(e) => {
          if (e.target === checkoutDialogRef.current) closeCheckout();
        }}
      >
        {completedOrder ? (
          <div>
            <div className="dialog-head">
              <h1 id="checkout-title">Order {completedOrder.orderNumber}</h1>
              <button type="button" className="btn btn-ghost btn-sm" onClick={closeCheckout}>
                Close
              </button>
            </div>
            <div
              className={`alert ${
                completedOrder.state === 'confirmed' ? 'alert-success' : 'alert-error'
              }`}
            >
              Order <strong>{completedOrder.orderNumber}</strong> is{' '}
              <strong>{completedOrder.state.toUpperCase()}</strong>
            </div>
            <p style={{ fontSize: 13, color: 'var(--muted)' }}>
              {completedOrder.fulfillmentMode === 'pickup'
                ? 'Store Pickup at Metro Gadgetz, Thillai Nagar, Trichy'
                : `Shipping to: ${completedOrder.address.fullName}, ${completedOrder.address.line1}, ${completedOrder.address.city} (${completedOrder.address.postalCode})`}
            </p>
            <div style={{ margin: '16px 0' }}>
              {completedOrder.lines.map((l) => (
                <div key={l.id} className="summary-line">
                  <span>
                    {l.productName} ({l.variantTitle}) × {l.quantity}
                  </span>
                  <span>{formatMoney(l.lineTotalMinor, completedOrder.currency)}</span>
                </div>
              ))}
              <div className="summary-total">
                <span>Paid Total</span>
                <span>{formatMoney(completedOrder.grandTotalMinor, completedOrder.currency)}</span>
              </div>
            </div>
            <button type="button" className="btn btn-lime" onClick={closeCheckout}>
              Continue Shopping
            </button>
          </div>
        ) : paymentAttempt ? (
          <div>
            <div className="dialog-head">
              <h1 id="checkout-title">Complete Payment</h1>
              <button type="button" className="btn btn-ghost btn-sm" onClick={closeCheckout}>
                Close
              </button>
            </div>
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>
              Provider: <strong>{paymentAttempt.provider}</strong> · Ref:{' '}
              <code>{paymentAttempt.providerReference}</code>
            </p>
            <p style={{ fontSize: 22, fontWeight: 800, margin: '12px 0' }}>
              Amount: {formatMoney(paymentAttempt.amountMinor, paymentAttempt.currency)}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 18 }}>
              <button
                type="button"
                className="btn btn-lime"
                disabled={submitting}
                onClick={() => handleSimulateGateway('payment.captured')}
              >
                Simulate Payment Success
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={submitting}
                onClick={() => handleSimulateGateway('payment.failed')}
              >
                Simulate Payment Failure
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePlaceOrder}>
            <div className="dialog-head">
              <h1 id="checkout-title">Checkout</h1>
              <button type="button" className="btn btn-ghost btn-sm" onClick={closeCheckout}>
                Close
              </button>
            </div>

            <div className="form-grid">
              <div className="form-field full">
                <label htmlFor="fulfillment">Fulfillment</label>
                <select
                  id="fulfillment"
                  value={fulfillmentMode}
                  onChange={(e) => setFulfillmentMode(e.target.value as 'delivery' | 'pickup')}
                >
                  <option value="delivery">Home Delivery</option>
                  <option value="pickup">Store Pickup — Thillai Nagar, Trichy</option>
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="fullName">Full Name</label>
                <input
                  id="fullName"
                  name="name"
                  autoComplete="name"
                  required
                  autoFocus
                  value={address.fullName}
                  onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label htmlFor="phone">Phone</label>
                <input
                  id="phone"
                  name="tel"
                  type="tel"
                  autoComplete="tel"
                  required
                  value={address.phone}
                  onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                />
              </div>
              <div className="form-field full">
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={address.email}
                  onChange={(e) => setAddress({ ...address, email: e.target.value })}
                />
              </div>
              <div className="form-field full">
                <label htmlFor="line1">Address Line 1</label>
                <input
                  id="line1"
                  name="address-line1"
                  autoComplete="address-line1"
                  required
                  value={address.line1}
                  onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label htmlFor="city">City</label>
                <input
                  id="city"
                  name="address-level2"
                  autoComplete="address-level2"
                  required
                  value={address.city}
                  onChange={(e) => setAddress({ ...address, city: e.target.value })}
                />
              </div>
              <div className="form-field">
                <label htmlFor="postalCode">Postal Code</label>
                <input
                  id="postalCode"
                  name="postal-code"
                  autoComplete="postal-code"
                  required
                  value={address.postalCode}
                  onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button type="submit" className="btn btn-lime" disabled={submitting}>
                {submitting ? 'Reserving Stock...' : 'Reserve & Pay'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={closeCheckout}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
