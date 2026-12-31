// Explicit contracts for local synthetic fixtures, not labels for live sites.
// All unlisted site fields are non-targets and must retain their original state.
const GENERATED = Object.freeze({ generatedFrom: "overlay-preview", length: 20 });
const login = (expect = { "#email": "user@test.com", "#password": "Secret123!" }, triggerField = "#password") => ({ formType: "login", triggerField, expect });
const signup = (extra = {}, confirm = true) => ({ formType: "signup", triggerField: "#new-pw", expect: { "#email": "user@test.com", "#new-pw": GENERATED, ...(confirm ? { "#confirm": GENERATED } : {}), ...extra } });
const card = (expect = {}, triggerField = "#cc-number") => ({ formType: "checkout", triggerField, expect: { "#cc-number": "4111111111111111", "#cc-csc": "123", "#cc-name": "Jane Doe", ...expect } });
const identity = (expect) => ({ formType: "identity", triggerField: "#first", expect: { "#first": "Jane", "#last": "Doe", ...expect } });

export const FIXTURE_META = {
  "login-simple": login(),
  "login-honeypot": login(),
  "login-shadow-dom": login(),
  "login-with-search-bar": login(),
  // Preserve the historical negative contract. A recovery email may be a legitimate
  // opportunity by product policy, but that decision cannot silently relabel this gate.
  "login-forgot-password": { formType: "unknown", triggerField: "#email", expect: {} },
  "login-react-controlled": login(),
  "login-angular-material": login(),
  "login-de-locale": login(),
  // This HTML actually has a password-only login. There is no email target;
  // contact/newsletter fields in its header MUST remain unchanged.
  "login-false-positives": login({ "#password": "Secret123!" }),
  "login-multistep-email": login({ "#email": "user@test.com" }, "#email"),
  "username-first-step": { formType: "login", triggerField: "#username", expect: { "#username": "user@test.com" } },
  "login-multistep-password": login({ "#password": "Secret123!" }),
  "login-spa-route-change": login(),
  "login-hidden-username": login(),
  "login-with-totp": login(),
  "login-closed-shadow": login(),
  "register-simple": signup({ "#username": "user@test.com" }),
  "register-confirm-fr": signup(),
  "register-multifield": signup({}, false),
  "register-with-newsletter": signup({}, false),
  "register-de-locale": signup(),
  "register-no-confirm": signup({}, false),
  "register-multistep-email": { formType: "signup", triggerField: "#email", expect: { "#email": "user@test.com" } },
  "register-multistep-password": { formType: "signup", triggerField: "#new-pw", expect: { "#new-pw": GENERATED, "#confirm": GENERATED } },
  "change-password": { formType: "changePassword", triggerField: "#current", expect: { "#current": "Secret123!", "#new": "Secret123!", "#confirm": "Secret123!" } },
  "cards-simple": card({ "#cc-exp": "12/28" }),
  "cards-expiry-split": card({ "#cc-exp-month": "12", "#cc-exp-year": "28" }),
  // The synthetic select only offers 2025. Supply a card whose expiry is actually
  // offered, rather than omitting this required field from the oracle.
  "cards-expiry-select": { ...card({ "#cc-expiry": "12/2025" }), cardExpiry: "12/25" },
  "cards-expiry-select-split": card({ "#cc-exp-month": "12", "#cc-exp-year": "2028" }),
  "cards-custom-dropdown": card({ "#cc-expiry": "12/28" }),
  "cards-combined-input": { formType: "checkout", triggerField: "#card", expect: { "#card": "4111111111111111", "#cc-name": "Jane Doe" } },
  "cards-stripe-like": { formType: "checkout", triggerField: "#cardnumber", expect: { "#cardnumber": "4111111111111111", "#expiry": "12/28", "#cvc": "123" } },
  "cards-with-iban": card({ "#cc-exp": "12/28" }),
  "identity-simple": identity({ "#street": "1 rue de Test", "#apt": "Apt 2", "#city": "Paris", "#state": "IDF", "#zip": "75001", "#country": "FR", "#phone": "+33123456789" }),
  "identity-multisection-fr": identity({ "#street": "1 rue de Test", "#city": "Paris", "#cp": "75001", "#pays": "FR" }),
  "identity-dob-3-selects": identity({ "#dob-day": "3", "#dob-month": "2", "#dob-year": "1990", "#street": "1 rue de Test", "#city": "Paris", "#cp": "75001" }),
  "identity-custom-fields": identity({ "#email": "jane@test.com", "#phone": "+33123456789", "#company": "Test Company" }),
  "identity-shipping-billing": { formType: "identity", triggerField: "#s-first", expect: { "#s-first": "Jane", "#s-last": "Doe", "#s-address": "1 rue de Test", "#s-city": "Paris", "#s-zip": "75001" } },
  "v3-multi-form": login({ "#f1 #email": "user@test.com", "#f1 #password": "Secret123!" }, "#f1 #password"),
  "v3-ads-neighbour": login(),
  "v3-totp": { formType: "totp", triggerField: "#otp", expect: { "#otp": "123456" } },
  "negative-search": { formType: "unknown", triggerField: "#q", expect: {} },
  "negative-newsletter": { formType: "unknown", triggerField: "#newsletter", expect: {} },
  "negative-contact": { formType: "unknown", triggerField: "#message", expect: {} }
};

// Purely neutral traps are separate from the policy-ambiguous recovery fixture.
export const INLINE_FIXTURES = {
  "v3-multi-form": '<!doctype html><title>Sign in</title><form id="f1"><input id="email" name="email" type="email" autocomplete="username"><input id="password" name="password" type="password" autocomplete="current-password"><button>Sign in</button></form><form id="f2"><input id="other-user" name="user2" autocomplete="username"><input id="other-password" name="pw2" type="password" autocomplete="current-password"><button>Sign in to another account</button></form>',
  "v3-ads-neighbour": '<!doctype html><title>Sign in</title><iframe name="google_ads_iframe" srcdoc="<input id=ad-search name=q type=search value=sentinel>"></iframe><form><input id="email" name="email" type="email" autocomplete="username"><input id="password" name="password" type="password" autocomplete="current-password"><button>Sign in</button></form>',
  "v3-totp": '<!doctype html><title>Two-factor verification</title><form><input id="otp" name="otp" autocomplete="one-time-code" inputmode="numeric" maxlength="6"><input id="coupon" name="coupon" value="untouched"><button>Verify</button></form>',
  "negative-search": '<!doctype html><title>Search</title><form><label>Search products<input id="q" type="search" name="q"></label><button>Search</button></form>',
  "negative-newsletter": '<!doctype html><title>Newsletter</title><form><label>Newsletter subscription<input id="newsletter" type="text" name="newsletter" placeholder="Subscribe to newsletter"></label><button>Subscribe</button></form>',
  "negative-contact": '<!doctype html><title>Contact support</title><form><label>Your message<textarea id="message" name="message"></textarea></label><button>Send message</button></form>',
  "username-first-step": '<!doctype html><html><head></head><body><form onsubmit="return false"><label>Email <input id="username" name="username" type="email" autocomplete="username"></label><button type="button">Continue</button></form></body></html>'
};
export const CI_SUBSET = [
  "login-simple", "login-honeypot", "login-shadow-dom", "login-with-search-bar", "login-forgot-password", "login-react-controlled", "login-angular-material", "login-de-locale", "login-false-positives",
  "register-simple", "register-confirm-fr", "register-with-newsletter", "register-de-locale", "register-no-confirm",
  "cards-simple", "cards-expiry-split", "cards-expiry-select", "cards-stripe-like",
  "identity-simple", "identity-dob-3-selects", "identity-shipping-billing", "change-password",
  ...Object.keys(INLINE_FIXTURES).filter(name => name.startsWith("negative-"))
];
export const HOST_ONLY_POSITIVES = CI_SUBSET.filter(name => !["login", "unknown"].includes(FIXTURE_META[name].formType));
