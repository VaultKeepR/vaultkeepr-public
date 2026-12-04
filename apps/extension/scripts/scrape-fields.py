#!/usr/bin/env python3
"""
VaultKeepR — Form Field Scraper for Training Data

Scrapes registration/checkout/address forms from popular FR/EN sites
and extracts input field attributes for scoring calibration.

Usage: python3 scripts/scrape-fields.py
Output: Prints training data ready for test-scoring.mjs
"""

import json
import re
import sys
from urllib.parse import urljoin
from datetime import datetime

try:
    import requests
    from bs4 import BeautifulSoup
except ImportError:
    print("Installing dependencies...")
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "requests", "beautifulsoup4", "-q"])
    import requests
    from bs4 import BeautifulSoup

# ── Sites to scrape ──────────────────────────────────────────
# Each entry: (domain, url, description)
SITES = [
    # ═══ FR E-Commerce ═══
    ("cdiscount.com", "https://clients.cdiscount.com/Account/Subscription.html", "Inscription Cdiscount"),
    ("fnac.com", "https://secure.fnac.com/identity/server/connect/register", "Inscription Fnac"),
    ("darty.com", "https://www.darty.com/webapp/wcs/stores/controller/Inscription", "Inscription Darty"),
    ("boulanger.com", "https://www.boulanger.com/inscription", "Inscription Boulanger"),
    ("lepetitvapoteur.com", "https://www.lepetitvapoteur.com/fr/authentification?create_account=1", "Inscription LPV"),
    ("laposte.fr", "https://www.laposte.fr/outils/track-and-confirm/authentification", "La Poste"),
    ("leboncoin.fr", "https://www.leboncoin.fr/inscription", "Inscription LeBonCoin"),
    ("vinted.fr", "https://www.vinted.fr/member/general/signup", "Inscription Vinted"),
    ("sncf-connect.com", "https://www.sncf-connect.com/app/account/signup", "Inscription SNCF"),
    ("amazon.fr", "https://www.amazon.fr/ap/register", "Inscription Amazon FR"),
    ("rakuten.com", "https://fr.shopping.rakuten.com/newlogin/register", "Inscription Rakuten"),
    
    # ═══ FR Administration ═══
    ("impots.gouv.fr", "https://cfspart.impots.gouv.fr/LoginMDP", "Impôts login"),
    ("ameli.fr", "https://assure.ameli.fr/PortailAS/appmanager/PortailAS/assure", "Ameli login"),
    ("service-public.fr", "https://www.service-public.fr/compte/se-connecter", "Service Public"),
    
    # ═══ EN E-Commerce ═══
    ("amazon.com", "https://www.amazon.com/ap/register", "Amazon US Register"),
    ("ebay.com", "https://signup.ebay.com/pa/crte", "eBay Register"),
    ("etsy.com", "https://www.etsy.com/join", "Etsy Register"),
    ("target.com", "https://www.target.com/account", "Target Account"),
    ("bestbuy.com", "https://www.bestbuy.com/identity/global/createAccount", "BestBuy Register"),
    ("walmart.com", "https://www.walmart.com/account/signup", "Walmart Register"),
    
    # ═══ Payment / Checkout ═══
    ("stripe.com", "https://stripe.com/docs/payments/checkout", "Stripe Checkout Docs"),
    ("paypal.com", "https://www.paypal.com/signin", "PayPal Login"),
    
    # ═══ FR/EN Services ═══
    ("github.com", "https://github.com/signup", "GitHub Signup"),
    ("gitlab.com", "https://gitlab.com/users/sign_up", "GitLab Signup"),
    ("proton.me", "https://account.proton.me/signup", "Proton Signup"),
    ("ovh.com", "https://www.ovh.com/auth/signup/", "OVH Signup"),
    ("free.fr", "https://subscribe.free.fr/", "Free Signup"),
    ("orange.fr", "https://login.orange.fr/", "Orange Login"),
]

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7",
}


def get_label_text(soup, field):
    """Try to find the label text associated with a field."""
    labels = []
    
    # 1. <label for="id">
    field_id = field.get("id")
    if field_id:
        label = soup.find("label", attrs={"for": field_id})
        if label:
            labels.append(label.get_text(strip=True))
    
    # 2. <label for="name">
    field_name = field.get("name")
    if field_name:
        label = soup.find("label", attrs={"for": field_name})
        if label:
            labels.append(label.get_text(strip=True))
    
    # 3. Parent <label>
    parent_label = field.find_parent("label")
    if parent_label:
        text = parent_label.get_text(strip=True)
        # Remove the input's own text if it has any
        if text:
            labels.append(text)
    
    # 4. Previous sibling label
    prev = field.find_previous_sibling("label")
    if prev:
        labels.append(prev.get_text(strip=True))
    
    return " | ".join(labels) if labels else ""


def extract_fields(html, domain):
    """Extract all form fields from HTML."""
    soup = BeautifulSoup(html, "html.parser")
    fields = []
    
    for el in soup.find_all(["input", "select", "textarea"]):
        tag = el.name
        field_type = (el.get("type") or "").lower()
        
        # Skip hidden/submit/button
        if field_type in ("hidden", "submit", "button", "image", "reset"):
            continue
        
        name = el.get("name", "")
        field_id = el.get("id", "")
        autocomplete = el.get("autocomplete", "")
        placeholder = el.get("placeholder", "")
        aria_label = el.get("aria-label", "")
        label_text = get_label_text(soup, el)
        
        # Skip empty fields (no identifying attributes at all)
        if not any([name, field_id, autocomplete, placeholder, aria_label, label_text]):
            continue
        
        fields.append({
            "tagName": tag,
            "type": field_type,
            "name": name,
            "id": field_id,
            "autocomplete": autocomplete,
            "placeholder": placeholder,
            "ariaLabel": aria_label,
            "labelText": label_text,
            "domain": domain,
        })
    
    return fields


def classify_field(f):
    """Auto-classify a field based on its attributes (best guess)."""
    ac = f["autocomplete"].lower()
    name = f["name"].lower()
    fid = f["id"].lower()
    ph = f["placeholder"].lower()
    label = f["labelText"].lower()
    ftype = f["type"].lower()
    all_ctx = f"{ac} {name} {fid} {ph} {label}"
    
    # Password
    if ftype == "password":
        return "password"
    
    # Search
    if ftype == "search" or re.search(r"search|recherche|query", all_ctx):
        return "ignore"
    
    # Autocomplete-based (strongest)
    ac_map = {
        "username": "login", "email": "email",
        "given-name": "firstName", "family-name": "lastName", "name": "fullName",
        "tel": "phone", "tel-national": "phone",
        "street-address": "address", "address-line1": "address",
        "address-line2": "address2",
        "postal-code": "zip", "address-level2": "city",
        "address-level1": "state",
        "country": "country", "country-name": "country",
        "organization": "company",
        "cc-number": "cardNumber", "cc-exp": "cardExpiry",
        "cc-csc": "cardCvv", "cc-name": "cardHolder",
        "bday": "birthDate",
        "new-password": "password", "current-password": "password",
    }
    if ac in ac_map:
        return ac_map[ac]
    
    # Alias field (PrestaShop)
    if name == "alias" or fid == "alias":
        return "alias"
    
    # Newsletter / discount / coupon
    if re.search(r"newsletter|discount|coupon|promo|subscribe|abonne", all_ctx):
        return "ignore"
    
    # Heuristic matching
    patterns = [
        ("email", r"email|e-mail|courriel|mail"),
        ("firstName", r"first.?name|prénom|prenom|given.?name|fname"),
        ("lastName", r"last.?name|nom.?de.?famille|family.?name|surname|lname"),
        ("fullName", r"full.?name|nom.?complet|your.?name"),
        ("login", r"user.?name|identifiant|login|userid|log.?on|pseudo"),
        ("phone", r"phone|téléphone|telephone|mobile|portable|cell|gsm"),
        ("address", r"address|adresse|street|rue|addr"),
        ("zip", r"zip|postal|code.?postal|postcode|cp\b"),
        ("city", r"city|ville|town|commune|locality"),
        ("state", r"state|province|region|région|département|county"),
        ("country", r"country|pays"),
        ("company", r"company|entreprise|société|organization|organisation"),
        ("birthDate", r"birth|naissance|dob|birthday"),
        ("civility", r"civili|gender|sex|titre|salut"),
        ("cardNumber", r"card.?number|numéro.?de.?carte|cc.?num"),
        ("cardExpiry", r"expir|exp.?date|échéance"),
        ("cardCvv", r"cvv|cvc|csc|security.?code"),
    ]
    
    for category, pattern in patterns:
        if re.search(pattern, all_ctx, re.IGNORECASE):
            return category
    
    return "TODO"


def format_as_test_entry(f, classification):
    """Format a field as a test-scoring.mjs entry."""
    attrs = {}
    if f["tagName"] != "input":
        attrs["tagName"] = f["tagName"]
    if f["type"]:
        attrs["type"] = f["type"]
    if f["name"]:
        attrs["name"] = f["name"]
    if f["id"]:
        attrs["id"] = f["id"]
    if f["autocomplete"]:
        attrs["autocomplete"] = f["autocomplete"]
    if f["placeholder"]:
        attrs["placeholder"] = f["placeholder"]
    if f["ariaLabel"]:
        attrs["ariaLabel"] = f["ariaLabel"]
    if f["labelText"]:
        attrs["labelText"] = f["labelText"]
    
    label_name = f["name"] or f["id"] or f["type"] or "field"
    return f'  {{ label: "{f["domain"]}: {label_name}", attrs: {json.dumps(attrs, ensure_ascii=False)}, expected: "{classification}" }},'


def scrape_site(domain, url, description):
    """Scrape a single site and return field data."""
    try:
        resp = requests.get(url, headers=HEADERS, timeout=10, allow_redirects=True)
        if resp.status_code != 200:
            return None, f"HTTP {resp.status_code}"
        
        fields = extract_fields(resp.text, domain)
        if not fields:
            return None, "No fields found"
        
        return fields, None
    except requests.exceptions.Timeout:
        return None, "Timeout"
    except requests.exceptions.ConnectionError:
        return None, "Connection error"
    except Exception as e:
        return None, str(e)


def main():
    print("╔══════════════════════════════════════════════════════════╗")
    print("║  VaultKeepR — Form Field Scraper                       ║")
    print(f"║  {datetime.now().strftime('%Y-%m-%d %H:%M')}                                       ║")
    print("╚══════════════════════════════════════════════════════════╝\n")
    
    all_entries = []
    stats = {"success": 0, "failed": 0, "fields": 0}
    
    for domain, url, description in SITES:
        sys.stdout.write(f"  🔍 {domain:30s} ... ")
        sys.stdout.flush()
        
        fields, error = scrape_site(domain, url, description)
        
        if error:
            print(f"❌ {error}")
            stats["failed"] += 1
            continue
        
        entries = []
        for f in fields:
            classification = classify_field(f)
            entry = format_as_test_entry(f, classification)
            entries.append(entry)
        
        print(f"✅ {len(fields)} fields")
        stats["success"] += 1
        stats["fields"] += len(fields)
        
        all_entries.append(f"  // ═══ {domain} — {description} ═══")
        all_entries.extend(entries)
    
    print(f"\n📊 Results: {stats['success']}/{stats['success'] + stats['failed']} sites, {stats['fields']} fields captured\n")
    
    # Output training data
    output_file = "scripts/scraped-training-data.mjs"
    training_data = "// Auto-generated training data — " + datetime.now().isoformat() + "\n"
    training_data += "// Review and fix 'TODO' classifications before using\n\n"
    training_data += "export const SCRAPED_DATASET = [\n"
    training_data += "\n".join(all_entries)
    training_data += "\n];\n"
    
    with open(output_file, "w") as f:
        f.write(training_data)
    
    print(f"💾 Saved to {output_file}")
    print(f"   Review fields marked 'TODO' and fix classifications")
    
    # Also print summary
    print(f"\n{'─' * 60}")
    print("📋 TRAINING DATA (copy to test-scoring.mjs):\n")
    print("\n".join(all_entries))


if __name__ == "__main__":
    main()
