// Translate every string when adding a language. No implicit English fallback.
const en = {
  nav: { home: 'Home', products: 'Products', articles: 'Articles', contact: 'Contact', label: 'Main navigation', languages: 'Choose language', skip: 'Skip to content' },
  home: { title: 'B2B export catalog', description: 'A demonstration of a product-led B2B export website. Replace with your verified business information.', heading: 'Help buyers find the right product', intro: 'Use this space to explain what you supply, who you serve and how buyers can confirm the right specification.', explore: 'Explore the catalog', featured: 'Featured products' },
  products: { title: 'Products', description: 'Browse product specifications and contact the supplier for requirements.', intro: 'Compare specifications, applications and ordering requirements.', catalog: 'Product catalog', information: 'Product information', download: 'Download document', discuss: 'Discuss your requirements', faq: 'Frequently asked questions',
    all: 'All products', categories: 'Product categories', pagination: 'Product list pages', page: 'Page {n}', previous: 'Previous page', next: 'Next page', breadcrumb: 'Breadcrumb',
    empty: 'No products found.', placeholder: 'Product image coming soon', categoryContent: '{name}: range and specifications',
    quote: 'Get a Quote', quoteFor: 'Get a quote for {name}', quoteMessage: 'Product: {name}', features: 'Features',
    overview: 'Overview', overviewTitle: 'Product overview', packaging: 'Packaging', packagingTitle: 'Packaging options', shipping: 'Shipping', shippingTitle: 'Shipping and delivery',
    documents: 'Documents', documentsTitle: 'Product documents', viewAll: 'View all products', viewAllIn: 'View all {name}' },
  search: { title: 'Search', description: 'Search products and articles.', label: 'Search products and articles', placeholder: 'Product name, model or topic', button: 'Search', hint: 'Enter a product name, model or topic.', results: 'Results for “{q}”', none: 'No results for “{q}”.', products: 'Browse all products', unavailable: 'Search is temporarily unavailable. Please try again in a few minutes.', contact: 'Contact us', product: 'Product', category: 'Product category', article: 'Article', postCategory: 'Article category' },
  // The visible section name ("Articles", "Blog", "News"…) is set here; the path stays /posts/ (src/lib/paths.mjs).
  articles: { title: 'Articles', description: 'Product and company updates.', empty: 'No articles have been published yet.', tags: 'Tags', author: 'Author', authorArticles: 'Articles by this author',
    all: 'All articles', categories: 'Article categories', pagination: 'Article list pages', tag: 'Tag: {name}', tagDescription: 'Articles tagged {name}.', toc: 'Table of Contents', tocLabel: 'Table of contents',
    categoryContent: 'About {name}', neighbors: 'Previous and next articles', previous: 'Previous', next: 'Next' },
  share: { title: 'Share', on: 'Share on {name}' },
  related: { products: 'Related Products', posts: 'Related Articles' },
  contact: { title: 'Contact', description: 'Contact the supplier to discuss product requirements and request information.', heading: 'Discuss your requirements', intro: 'Share the product, specification, quantity and destination relevant to your request.', email: 'Email', unconfigured: 'Contact details have not been configured in this demonstration.' },
  privacy: {
    title: 'Privacy and cookies', description: "Information about this website's cookie settings and optional Google services.",
    notice: "This starter notice must be completed with the website operator's actual privacy information before public launch.",
    cookiesTitle: 'Cookie choices', enabled: 'We use a preference cookie to remember your choices for up to 180 days. Optional Google tags are loaded only after you allow their category.',
    withdraw: 'You can change your choices using Cookie settings in the footer. Withdrawing a previously enabled category reloads the page. This does not remove data already received by a service provider.',
    analyticsConfigured: 'configured, subject to your analytics choice', adsConfigured: 'configured, subject to your advertising choice', notConfigured: 'not configured',
    disabled: "The included consent dialog and Google tag integration are disabled. Previously stored preferences can be removed using your browser's site-data controls.",
    dataTitle: 'Contact and data handling', dataNotice: 'The operator must describe actual inquiry handling, service providers, retention and contact arrangements here before launch.',
    inquiryEnabled: 'The configured inquiry form sends your contact details and message through a server function to RXCMS. It uses Cloudflare Turnstile for spam prevention. This security service is separate from the optional Google categories.',
    inquiryDisabled: 'The RXCMS inquiry form is currently disabled. Email links open your email application.', contact: 'Contact information',
  },
  about: { title: 'About us', description: 'Company background, capabilities and how we work with buyers.', notice: "This starter page must be completed with the company's confirmed background, capabilities, certifications and facilities before public launch.", contact: 'Contact us' },
  terms: { title: 'Terms and conditions', description: 'Terms for using this website.', notice: "This starter notice must be completed with the website operator's actual terms of use before public launch.", contact: 'Contact information' },
  thanks: { title: 'Thank you', description: 'Your inquiry has been received.', heading: 'Thank you for your inquiry', text: 'We have received your message. Our team will review your requirements and get back to you as soon as possible.', home: 'Return to Home', products: 'Explore Our Products' },
  serverError: { title: 'Server error', description: 'The page could not be loaded.', heading: 'Something went wrong', intro: "We couldn't load this page right now. Please try again later, or contact us if you need assistance.", home: 'Return to Home', contact: 'Contact Us' },
  removed: { title: 'Content removed', description: 'This content is no longer available.', heading: 'This content has been removed', intro: 'This page is no longer available.', browse: 'Browse products' },
  notFound: { title: 'Page not found', description: 'The requested page could not be found.', intro: 'Check the address or return to the product catalog.', browse: 'Browse products' },
  inquiry: {
    name: 'Name', email: 'Email', mobile: 'Phone / WhatsApp', company: 'Company', message: 'Message', website: 'Website',
    optional: 'optional', required: 'required', dialCode: 'Country code', phonePlaceholder: 'Phone number',
    privacyBefore: 'See our', privacyLink: 'privacy notice', privacyAfter: 'for inquiry processing and spam prevention.', submit: 'Send inquiry',
    emailRequired: 'Please enter your email', emailInvalid: 'Please enter a valid email address', messageRequired: 'Please enter your message', security: 'Please complete the security check.', submitting: 'Submitting…',
    savedReview: 'Your inquiry was saved for review.', saved: 'Your inquiry has been received.', notSaved: 'Your inquiry was not saved. Please check the form or contact us by email.', unknown: 'We could not confirm receipt. Please contact us before submitting again.',
  },
  cookie: {
    necessaryTitle: 'Necessary storage', necessaryDescription: 'We store your cookie choices so this site can remember them. This preference storage is always enabled.',
    analyticsTitle: 'Analytics', analyticsDescription: 'Allow Google Analytics to measure how visitors use this website.', adsTitle: 'Advertising', adsDescription: 'Allow Google Ads storage, advertising user data and ad personalization.',
    title: 'Your privacy choices', optionalDescription: 'You can accept or reject optional analytics and advertising, or choose your preferences. Necessary preference storage remains enabled.', necessaryOnlyDescription: 'This site currently uses only necessary storage to remember your privacy choices. No Google analytics or advertising tags are configured.',
    accept: 'Accept all', reject: 'Reject optional', settings: 'Cookie settings', save: 'Save preferences', close: 'Close settings',
  },
};

const de = {
  nav: { home: 'Startseite', products: 'Produkte', articles: 'Artikel', contact: 'Kontakt', label: 'Hauptnavigation', languages: 'Sprache wählen', skip: 'Zum Inhalt springen' },
  home: { title: 'B2B-Exportkatalog', description: 'Beispiel einer produktorientierten B2B-Exportwebsite. Durch bestätigte Unternehmensangaben ersetzen.', heading: 'Das passende Produkt finden', intro: 'Beschreiben Sie hier Ihr Angebot, Ihre Zielgruppen und wie Käufer die passenden Spezifikationen prüfen können.', explore: 'Katalog ansehen', featured: 'Ausgewählte Produkte' },
  products: { title: 'Produkte', description: 'Produktspezifikationen ansehen und Anforderungen mit dem Lieferanten besprechen.', intro: 'Spezifikationen, Anwendungen und Bestellanforderungen vergleichen.', catalog: 'Produktkatalog', information: 'Produktinformationen', download: 'Dokument herunterladen', discuss: 'Anforderungen besprechen', faq: 'Häufige Fragen',
    all: 'Alle Produkte', categories: 'Produktkategorien', pagination: 'Seiten der Produktliste', page: 'Seite {n}', previous: 'Vorherige Seite', next: 'Nächste Seite', breadcrumb: 'Brotkrümelnavigation',
    empty: 'Keine Produkte gefunden.', placeholder: 'Produktbild folgt', categoryContent: '{name}: Sortiment und Spezifikationen',
    quote: 'Angebot anfordern', quoteFor: 'Angebot anfordern: {name}', quoteMessage: 'Produkt: {name}', features: 'Merkmale',
    overview: 'Überblick', overviewTitle: 'Produktüberblick', packaging: 'Verpackung', packagingTitle: 'Verpackungsoptionen', shipping: 'Versand', shippingTitle: 'Versand und Lieferung',
    documents: 'Dokumente', documentsTitle: 'Produktdokumente', viewAll: 'Alle Produkte ansehen', viewAllIn: 'Alle {name} ansehen' },
  search: { title: 'Suche', description: 'Produkte und Artikel durchsuchen.', label: 'Produkte und Artikel durchsuchen', placeholder: 'Produktname, Modell oder Thema', button: 'Suchen', hint: 'Geben Sie einen Produktnamen, ein Modell oder ein Thema ein.', results: 'Ergebnisse für „{q}“', none: 'Keine Ergebnisse für „{q}“.', products: 'Alle Produkte ansehen', unavailable: 'Die Suche ist vorübergehend nicht verfügbar. Bitte versuchen Sie es in einigen Minuten erneut.', contact: 'Kontakt aufnehmen', product: 'Produkt', category: 'Produktkategorie', article: 'Artikel', postCategory: 'Artikelkategorie' },
  articles: { title: 'Artikel', description: 'Neuigkeiten zu Produkten und Unternehmen.', empty: 'Es wurden noch keine Artikel veröffentlicht.', tags: 'Schlagwörter', author: 'Autor', authorArticles: 'Artikel dieses Autors',
    all: 'Alle Artikel', categories: 'Artikelkategorien', pagination: 'Seiten der Artikelliste', tag: 'Schlagwort: {name}', tagDescription: 'Artikel mit dem Schlagwort {name}.', toc: 'Inhaltsverzeichnis', tocLabel: 'Inhaltsverzeichnis',
    categoryContent: 'Über {name}', neighbors: 'Vorheriger und nächster Artikel', previous: 'Vorheriger', next: 'Nächster' },
  share: { title: 'Teilen', on: 'Auf {name} teilen' },
  related: { products: 'Ähnliche Produkte', posts: 'Ähnliche Artikel' },
  contact: { title: 'Kontakt', description: 'Kontaktieren Sie den Lieferanten, um Produktanforderungen zu besprechen und Informationen anzufordern.', heading: 'Anforderungen besprechen', intro: 'Teilen Sie uns Produkt, Spezifikation, Menge und Bestimmungsort Ihrer Anfrage mit.', email: 'E-Mail an', unconfigured: 'Für diese Demonstration wurden noch keine Kontaktdaten hinterlegt.' },
  privacy: {
    title: 'Datenschutz und Cookies', description: 'Informationen zu den Cookie-Einstellungen dieser Website und optionalen Google-Diensten.',
    notice: 'Dieser Musterhinweis muss vor der Veröffentlichung um die tatsächlichen Datenschutzangaben des Betreibers ergänzt werden.',
    cookiesTitle: 'Cookie-Auswahl', enabled: 'Ein Einstellungs-Cookie speichert Ihre Auswahl bis zu 180 Tage. Optionale Google-Tags werden erst nach Ihrer Zustimmung zur jeweiligen Kategorie geladen.',
    withdraw: 'Sie können Ihre Auswahl über die Cookie-Einstellungen in der Fußzeile ändern. Beim Widerruf einer zuvor aktivierten Kategorie wird die Seite neu geladen. Bereits an einen Dienstanbieter übermittelte Daten werden dadurch nicht gelöscht.',
    analyticsConfigured: 'eingerichtet, abhängig von Ihrer Analyse-Auswahl', adsConfigured: 'eingerichtet, abhängig von Ihrer Werbe-Auswahl', notConfigured: 'nicht eingerichtet',
    disabled: 'Der enthaltene Einwilligungsdialog und die Google-Tag-Integration sind deaktiviert. Gespeicherte Einstellungen können Sie über die Website-Datenverwaltung Ihres Browsers löschen.',
    dataTitle: 'Kontakt und Datenverarbeitung', dataNotice: 'Der Betreiber muss hier vor der Veröffentlichung die tatsächliche Anfrageverarbeitung, Dienstanbieter, Aufbewahrung und Kontaktmöglichkeiten erläutern.',
    inquiryEnabled: 'Das eingerichtete Anfrageformular übermittelt Ihre Kontaktdaten und Nachricht über eine Serverfunktion an RXCMS. Cloudflare Turnstile dient dem Spamschutz. Dieser Sicherheitsdienst ist unabhängig von den optionalen Google-Kategorien.',
    inquiryDisabled: 'Das RXCMS-Anfrageformular ist derzeit deaktiviert. E-Mail-Links öffnen Ihr E-Mail-Programm.', contact: 'Kontaktinformationen',
  },
  about: { title: 'Über uns', description: 'Unternehmenshintergrund, Leistungen und Zusammenarbeit mit Einkäufern.', notice: 'Diese Musterseite muss vor der Veröffentlichung um die bestätigten Angaben des Unternehmens zu Hintergrund, Leistungen, Zertifizierungen und Produktion ergänzt werden.', contact: 'Kontakt aufnehmen' },
  terms: { title: 'Nutzungsbedingungen', description: 'Bedingungen für die Nutzung dieser Website.', notice: 'Dieser Musterhinweis muss vor der Veröffentlichung um die tatsächlichen Nutzungsbedingungen des Betreibers ergänzt werden.', contact: 'Kontaktinformationen' },
  thanks: { title: 'Vielen Dank', description: 'Ihre Anfrage ist eingegangen.', heading: 'Vielen Dank für Ihre Anfrage', text: 'Wir haben Ihre Nachricht erhalten. Unser Team prüft Ihre Anforderungen und meldet sich so bald wie möglich bei Ihnen.', home: 'Zur Startseite', products: 'Produkte ansehen' },
  serverError: { title: 'Serverfehler', description: 'Die Seite konnte nicht geladen werden.', heading: 'Etwas ist schiefgelaufen', intro: 'Die Seite kann gerade nicht geladen werden. Bitte versuchen Sie es später erneut oder kontaktieren Sie uns.', home: 'Zur Startseite', contact: 'Kontakt' },
  removed: { title: 'Inhalt entfernt', description: 'Dieser Inhalt ist nicht mehr verfügbar.', heading: 'Dieser Inhalt wurde entfernt', intro: 'Diese Seite ist nicht mehr verfügbar.', browse: 'Produkte ansehen' },
  notFound: { title: 'Seite nicht gefunden', description: 'Die angeforderte Seite wurde nicht gefunden.', intro: 'Prüfen Sie die Adresse oder kehren Sie zum Produktkatalog zurück.', browse: 'Produkte ansehen' },
  inquiry: {
    name: 'Name', email: 'E-Mail', mobile: 'Telefon / WhatsApp', company: 'Unternehmen', message: 'Nachricht', website: 'Website',
    optional: 'optional', required: 'Pflichtfeld', dialCode: 'Ländervorwahl', phonePlaceholder: 'Telefonnummer',
    privacyBefore: 'Lesen Sie unsere', privacyLink: 'Datenschutzhinweise', privacyAfter: 'zur Verarbeitung von Anfragen und zum Spamschutz.', submit: 'Anfrage senden',
    emailRequired: 'Bitte geben Sie Ihre E-Mail-Adresse ein', emailInvalid: 'Bitte geben Sie eine gültige E-Mail-Adresse ein', messageRequired: 'Bitte geben Sie Ihre Nachricht ein', security: 'Bitte führen Sie die Sicherheitsprüfung durch.', submitting: 'Wird gesendet…',
    savedReview: 'Ihre Anfrage wurde zur Prüfung gespeichert.', saved: 'Ihre Anfrage ist eingegangen.', notSaved: 'Ihre Anfrage wurde nicht gespeichert. Prüfen Sie das Formular oder kontaktieren Sie uns per E-Mail.', unknown: 'Der Eingang konnte nicht bestätigt werden. Kontaktieren Sie uns bitte, bevor Sie erneut senden.',
  },
  cookie: {
    necessaryTitle: 'Notwendige Speicherung', necessaryDescription: 'Wir speichern Ihre Cookie-Auswahl, damit diese Website sie berücksichtigen kann. Diese Einstellungsspeicherung ist immer aktiviert.',
    analyticsTitle: 'Analyse', analyticsDescription: 'Google Analytics darf die Nutzung dieser Website auswerten.', adsTitle: 'Werbung', adsDescription: 'Google Ads darf Werbedaten speichern, Nutzerdaten für Werbung verarbeiten und Anzeigen personalisieren.',
    title: 'Ihre Datenschutzauswahl', optionalDescription: 'Sie können optionale Analyse und Werbung akzeptieren, ablehnen oder einzeln einstellen. Die notwendige Einstellungsspeicherung bleibt aktiviert.', necessaryOnlyDescription: 'Diese Website verwendet derzeit nur die notwendige Speicherung Ihrer Datenschutzauswahl. Google-Analyse- und Werbe-Tags sind nicht eingerichtet.',
    accept: 'Alle akzeptieren', reject: 'Optionale ablehnen', settings: 'Cookie-Einstellungen', save: 'Auswahl speichern', close: 'Einstellungen schließen',
  },
};

export const dictionaries = { en, de };

export function validateDictionaries(locales, available = dictionaries) {
  const missing = new Set();
  function check(reference, value, path) {
    for (const [key, expected] of Object.entries(reference)) {
      const name = `${path}.${key}`;
      if (typeof expected === 'string') {
        if (typeof value?.[key] !== 'string' || !value[key].trim()) missing.add(name);
      } else check(expected, value?.[key], name);
    }
  }
  // Cross-check built-in dictionaries so a missing English key is also reported.
  for (const locale of locales) {
    for (const reference of Object.values(dictionaries)) check(reference, available[locale.code], locale.code);
  }
  if (missing.size) throw new Error(`Missing UI translations in src/i18n/ui.mjs:\n${[...missing].join('\n')}`);
}

export function useUi(locale = 'en') {
  const value = dictionaries[locale];
  if (!value) throw new Error(`Missing UI dictionary: ${locale}`);
  return value;
}
