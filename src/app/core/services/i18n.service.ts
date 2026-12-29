import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';

export type SupportedLocale = 'en' | 'fr' | 'de' | 'es' | 'ar' | 'hi';

export interface LocaleOption {
  code: SupportedLocale;
  label: string;
  nativeLabel: string;
  flag: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LOCALES: LocaleOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', flag: 'EN', dir: 'ltr' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', flag: 'FR', dir: 'ltr' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch', flag: 'DE', dir: 'ltr' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', flag: 'ES', dir: 'ltr' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', flag: 'AR', dir: 'rtl' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', flag: 'HI', dir: 'ltr' },
];

export type TranslationDict = Record<string, string>;

const TRANSLATIONS: Record<SupportedLocale, TranslationDict> = {
  en: {
    'announce.tagline': 'Crafted with care in India',
    'announce.worldwide': 'Made for spaces worldwide',
    'nav.home': 'Home',
    'nav.shop': 'Shop Rugs',
    'nav.story': 'Our Story',
    'nav.contact': 'Contact',
    'nav.track': 'Track Order',
    'nav.orders': 'My Orders',
    'nav.collections': 'Collections',
    'nav.categories': 'Categories',
    'nav.enquiry': 'Project Enquiry',
    'nav.custom': 'Custom Requirements',
    'nav.login': 'Login',
    'footer.trust1.title': 'Handcrafted in Bhadohi',
    'footer.trust1.sub': 'India’s heritage carpet capital',
    'footer.trust2.title': 'Worldwide Export',
    'footer.trust2.sub': 'Insured air & sea freight',
    'footer.trust3.title': 'Secure Payments',
    'footer.trust3.sub': 'Cards, UPI & Razorpay SSL',
    'footer.trust4.title': 'Bespoke Trade Program',
    'footer.trust4.sub': 'Hotels, architects & designers',
    'footer.cta.eyebrow': 'Soft Steps Carpets & Rugs',
    'footer.cta.title1': 'Crafted for spaces.',
    'footer.cta.title2': 'Made to last.',
    'footer.cta.desc': 'From thoughtfully designed rugs to bespoke export manufacturing, we partner with homes, hospitality brands, and interior architects across 40+ countries.',
    'footer.cta.btn1': 'Submit a detailed requirement',
    'footer.cta.btn2': 'Call +91 70071 31072',
    'footer.brand.desc': 'Luxury carpets and rugs crafted with attention to material, weave, and detail — exporting directly from India to homes, boutiques, and hotels worldwide.',
    'footer.badge.india': 'Made in India',
    'footer.badge.custom': 'Custom Projects',
    'footer.badge.global': 'Global Supply',
    'footer.social': 'Follow us',
    'footer.col.explore': 'Explore',
    'footer.col.care': 'Orders & Support',
    'footer.col.markets': 'Global Markets',
    'footer.col.connect': 'Let’s Connect',
    'footer.markets.note': 'Door-to-door insured export with customs documentation & sample kits.',
    'footer.payments.label': 'Accepted Payments',
    'footer.contact.intro': 'Have a product idea, trade inquiry, or export requirement? Speak with our studio team.',
    'footer.contact.mobile': 'Mobile / WhatsApp',
    'footer.contact.email': 'Export Desk',
    'footer.contact.studio': 'Origin Studio',
    'footer.contact.location': 'Bhadohi, Uttar Pradesh, India',
    'footer.newsletter.title': 'Trade & Collection Updates',
    'footer.newsletter.placeholder': 'Enter your email address',
    'footer.newsletter.cta': 'Subscribe',
    'footer.newsletter.done': 'Subscribed — thank you for joining!',
    'footer.legal.privacy': 'Privacy Policy',
    'footer.legal.terms': 'Terms & Conditions',
    'footer.copyright': '© 2026 Soft Steps Carpets & Rugs. All rights reserved.',
    'footer.credit': 'Designed & developed by',
    'footer.lang': 'Language',
    'cookie.eyebrow': 'Privacy Preference',
    'cookie.title': 'We respect your privacy',
    'cookie.desc': 'We use essential cookies to keep the site running smoothly and optional anonymous analytics to improve your experience.',
    'cookie.policy': 'Privacy Policy',
    'cookie.accept': 'Accept',
    'cookie.decline': 'Decline',
    'cookie.settings': 'Privacy',
  },
  fr: {
    'announce.tagline': 'Façonné avec soin en Inde',
    'announce.worldwide': 'Livré dans le monde entier',
    'nav.home': 'Accueil',
    'nav.shop': 'Catalogue',
    'nav.story': 'Notre Histoire',
    'nav.contact': 'Contact',
    'nav.track': 'Suivre commande',
    'nav.orders': 'Mes commandes',
    'nav.collections': 'Collections',
    'nav.categories': 'Catégories',
    'nav.enquiry': 'Demande projet',
    'nav.custom': 'Sur mesure',
    'nav.login': 'Connexion',
    'footer.trust1.title': 'Artisanat de Bhadohi',
    'footer.trust1.sub': 'Capitale indienne du tapis',
    'footer.trust2.title': 'Export Mondial',
    'footer.trust2.sub': 'Fret aérien et maritime assuré',
    'footer.trust3.title': 'Paiements Sécurisés',
    'footer.trust3.sub': 'Cartes, UPI & Razorpay SSL',
    'footer.trust4.title': 'Programme Professionnel',
    'footer.trust4.sub': 'Hôtels, architectes & designers',
    'footer.cta.eyebrow': 'Soft Steps Carpets & Rugs',
    'footer.cta.title1': 'Créés pour vos espaces.',
    'footer.cta.title2': 'Faits pour durer.',
    'footer.cta.desc': 'Des tapis d’exception à la fabrication sur mesure pour l’export, nous accompagnons maisons, hôtels et architectes dans plus de 40 pays.',
    'footer.cta.btn1': 'Soumettre un projet sur mesure',
    'footer.cta.btn2': 'Appeler +91 70071 31072',
    'footer.brand.desc': 'Tapis de luxe tissés à la main en Inde, livrés directement aux particuliers, boutiques et hôtels du monde entier.',
    'footer.badge.india': 'Fabriqué en Inde',
    'footer.badge.custom': 'Sur mesure',
    'footer.badge.global': 'Export mondial',
    'footer.social': 'Suivez-nous',
    'footer.col.explore': 'Explorer',
    'footer.col.care': 'Commandes & Aide',
    'footer.col.markets': 'Marchés Mondiaux',
    'footer.col.connect': 'Nous Contacter',
    'footer.markets.note': 'Export porte-à-porte assuré avec documents douaniers et échantillons.',
    'footer.payments.label': 'Paiements Acceptés',
    'footer.contact.intro': 'Un projet d’intérieur, une demande pro ou export ? Échangez avec notre atelier.',
    'footer.contact.mobile': 'Mobile / WhatsApp',
    'footer.contact.email': 'Service Export',
    'footer.contact.studio': 'Atelier d’Origine',
    'footer.contact.location': 'Bhadohi, Uttar Pradesh, Inde',
    'footer.newsletter.title': 'Nouveautés & Collections',
    'footer.newsletter.placeholder': 'Votre adresse e-mail',
    'footer.newsletter.cta': 'S’inscrire',
    'footer.newsletter.done': 'Inscription confirmée — merci !',
    'footer.legal.privacy': 'Confidentialité',
    'footer.legal.terms': 'Conditions générales',
    'footer.copyright': '© 2026 Soft Steps Carpets & Rugs. Tous droits réservés.',
    'footer.credit': 'Conçu et développé par',
    'footer.lang': 'Langue',
    'cookie.eyebrow': 'Confidentialité',
    'cookie.title': 'Nous respectons votre vie privée',
    'cookie.desc': 'Nous utilisons des cookies essentiels au fonctionnement du site et des statistiques anonymes optionnelles pour améliorer votre expérience.',
    'cookie.policy': 'Politique de confidentialité',
    'cookie.accept': 'Accepter',
    'cookie.decline': 'Refuser',
    'cookie.settings': 'Confidentialité',
  },
  de: {
    'announce.tagline': 'Handgefertigt in Indien',
    'announce.worldwide': 'Weltweiter Versand',
    'nav.home': 'Startseite',
    'nav.shop': 'Teppiche',
    'nav.story': 'Über uns',
    'nav.contact': 'Kontakt',
    'nav.track': 'Bestellung verfolgen',
    'nav.orders': 'Meine Bestellungen',
    'nav.collections': 'Kollektionen',
    'nav.categories': 'Kategorien',
    'nav.enquiry': 'Projektanfrage',
    'nav.custom': 'Maßanfertigung',
    'nav.login': 'Anmelden',
    'footer.trust1.title': 'Handwerk aus Bhadohi',
    'footer.trust1.sub': 'Indiens Teppich-Hauptstadt',
    'footer.trust2.title': 'Weltweiter Export',
    'footer.trust2.sub': 'Versicherter Luft- & Seefrachtversand',
    'footer.trust3.title': 'Sichere Zahlung',
    'footer.trust3.sub': 'Karten, UPI & Razorpay SSL',
    'footer.trust4.title': 'B2B & Objektgeschäft',
    'footer.trust4.sub': 'Hotels, Architekten & Designer',
    'footer.cta.eyebrow': 'Soft Steps Carpets & Rugs',
    'footer.cta.title1': 'Für Räume gefertigt.',
    'footer.cta.title2': 'Für Jahrzehnte gemacht.',
    'footer.cta.desc': 'Von handgeknüpften Einzelstücken bis zur maßgeschneiderten Exportproduktion beliefern wir Häuser, Hotels und Architekten in über 40 Ländern.',
    'footer.cta.btn1': 'Individuelle Anfrage senden',
    'footer.cta.btn2': 'Anrufen +91 70071 31072',
    'footer.brand.desc': 'Luxusteppiche mit höchster Material- und Webqualität — direkt aus unserem Studio in Indien weltweit geliefert.',
    'footer.badge.india': 'Made in India',
    'footer.badge.custom': 'Maßprojekte',
    'footer.badge.global': 'Weltweiter Versand',
    'footer.social': 'Folgen Sie uns',
    'footer.col.explore': 'Entdecken',
    'footer.col.care': 'Bestellungen & Service',
    'footer.col.markets': 'Exportmärkte',
    'footer.col.connect': 'Kontakt',
    'footer.markets.note': 'Versicherter Tür-zu-Tür-Export inkl. Zolldokumenten und Mustern.',
    'footer.payments.label': 'Zahlungsarten',
    'footer.contact.intro': 'Haben Sie eine Produktidee oder Exportanfrage? Sprechen Sie mit unserem Team.',
    'footer.contact.mobile': 'Telefon / WhatsApp',
    'footer.contact.email': 'Exportabteilung',
    'footer.contact.studio': 'Produktionsstudio',
    'footer.contact.location': 'Bhadohi, Uttar Pradesh, Indien',
    'footer.newsletter.title': 'Kollektions- & B2B-Updates',
    'footer.newsletter.placeholder': 'Ihre E-Mail-Adresse',
    'footer.newsletter.cta': 'Abonnieren',
    'footer.newsletter.done': 'Erfolgreich angemeldet — vielen Dank!',
    'footer.legal.privacy': 'Datenschutz',
    'footer.legal.terms': 'AGB',
    'footer.copyright': '© 2026 Soft Steps Carpets & Rugs. Alle Rechte vorbehalten.',
    'footer.credit': 'Entworfen & entwickelt von',
    'footer.lang': 'Sprache',
    'cookie.eyebrow': 'Datenschutz',
    'cookie.title': 'Wir respektieren Ihre Privatsphäre',
    'cookie.desc': 'Wir verwenden notwendige Cookies für den Betrieb der Website sowie optionale anonyme Analysen zur Verbesserung Ihres Besuchs.',
    'cookie.policy': 'Datenschutzerklärung',
    'cookie.accept': 'Akzeptieren',
    'cookie.decline': 'Ablehnen',
    'cookie.settings': 'Datenschutz',
  },
  es: {
    'announce.tagline': 'Hecho a mano en la India',
    'announce.worldwide': 'Envíos a todo el mundo',
    'nav.home': 'Inicio',
    'nav.shop': 'Alfombras',
    'nav.story': 'Nuestra Historia',
    'nav.contact': 'Contacto',
    'nav.track': 'Rastrear pedido',
    'nav.orders': 'Mis pedidos',
    'nav.collections': 'Colecciones',
    'nav.categories': 'Categorías',
    'nav.enquiry': 'Consulta de proyecto',
    'nav.custom': 'A medida',
    'nav.login': 'Acceso',
    'footer.trust1.title': 'Artesanía de Bhadohi',
    'footer.trust1.sub': 'Capital india de la alfombra',
    'footer.trust2.title': 'Exportación Global',
    'footer.trust2.sub': 'Carga aérea y marítima asegurada',
    'footer.trust3.title': 'Pagos Seguros',
    'footer.trust3.sub': 'Tarjetas, UPI y Razorpay SSL',
    'footer.trust4.title': 'Programa Profesional',
    'footer.trust4.sub': 'Hoteles, arquitectos y diseñadores',
    'footer.cta.eyebrow': 'Soft Steps Carpets & Rugs',
    'footer.cta.title1': 'Creadas para tu espacio.',
    'footer.cta.title2': 'Hechas para durar.',
    'footer.cta.desc': 'Desde alfombras artesanales hasta producción a medida para exportación, colaboramos con hogares, hoteles y arquitectos en más de 40 países.',
    'footer.cta.btn1': 'Enviar requisito detallado',
    'footer.cta.btn2': 'Llamar +91 70071 31072',
    'footer.brand.desc': 'Alfombras de lujo elaboradas con detalle artesanal y exportadas directamente desde la India para todo el mundo.',
    'footer.badge.india': 'Hecho en India',
    'footer.badge.custom': 'A medida',
    'footer.badge.global': 'Envío global',
    'footer.social': 'Síguenos',
    'footer.col.explore': 'Explorar',
    'footer.col.care': 'Pedidos y Soporte',
    'footer.col.markets': 'Mercados Globales',
    'footer.col.connect': 'Conectemos',
    'footer.markets.note': 'Exportación puerta a puerta asegurada con documentación aduanera.',
    'footer.payments.label': 'Pagos Aceptados',
    'footer.contact.intro': '¿Tienes un proyecto o consulta de exportación? Habla con nuestro equipo.',
    'footer.contact.mobile': 'Móvil / WhatsApp',
    'footer.contact.email': 'Exportaciones',
    'footer.contact.studio': 'Estudio de Origen',
    'footer.contact.location': 'Bhadohi, Uttar Pradesh, India',
    'footer.newsletter.title': 'Novedades y Colecciones',
    'footer.newsletter.placeholder': 'Tu correo electrónico',
    'footer.newsletter.cta': 'Suscribirse',
    'footer.newsletter.done': '¡Suscripción confirmada, gracias!',
    'footer.legal.privacy': 'Privacidad',
    'footer.legal.terms': 'Términos y condiciones',
    'footer.copyright': '© 2026 Soft Steps Carpets & Rugs. Todos los derechos reservados.',
    'footer.credit': 'Diseñado y desarrollado por',
    'footer.lang': 'Idioma',
    'cookie.eyebrow': 'Privacidad',
    'cookie.title': 'Respetamos tu privacidad',
    'cookie.desc': 'Usamos cookies esenciales para el funcionamiento del sitio y análisis anónimos opcionales para mejorar tu experiencia.',
    'cookie.policy': 'Política de privacidad',
    'cookie.accept': 'Aceptar',
    'cookie.decline': 'Rechazar',
    'cookie.settings': 'Privacidad',
  },
  ar: {
    'announce.tagline': 'صُنِع بعناية يدوياً في الهند',
    'announce.worldwide': 'شحن عالمي لجميع أنحاء العالم',
    'nav.home': 'الرئيسية',
    'nav.shop': 'تسوق السجاد',
    'nav.story': 'قصتنا',
    'nav.contact': 'اتصل بنا',
    'nav.track': 'تتبع الطلب',
    'nav.orders': 'طلباتي',
    'nav.collections': 'المجموعات',
    'nav.categories': 'الفئات',
    'nav.enquiry': 'استفسار مشروع',
    'nav.custom': 'تصميم خاص',
    'nav.login': 'دخول',
    'footer.trust1.title': 'صناعة يدوية من بادوهي',
    'footer.trust1.sub': 'عاصمة السجاد في الهند',
    'footer.trust2.title': 'تصدير عالمي',
    'footer.trust2.sub': 'شحن جوي وبحري مؤمّن',
    'footer.trust3.title': 'مدفوعات آمنة',
    'footer.trust3.sub': 'بطاقات و Razorpay SSL',
    'footer.trust4.title': 'برنامج المشاريع والفنادق',
    'footer.trust4.sub': 'فنادق ومعماريون ومصممون',
    'footer.cta.eyebrow': 'Soft Steps Carpets & Rugs',
    'footer.cta.title1': 'مُصممة لمساحتك.',
    'footer.cta.title2': 'مصنوعة لتدوم.',
    'footer.cta.desc': 'من السجاد الفاخر إلى التصنيع حسب الطلب للتصدير، نتعاون مع المنازل والفنادق والمصممين في أكثر من ٤٠ دولة.',
    'footer.cta.btn1': 'إرسال متطلبات مشروع خاص',
    'footer.cta.btn2': 'اتصل +91 70071 31072',
    'footer.brand.desc': 'سجاد فاخر مصنوع يدوياً بأعلى جودة من المواد والتفاصيل — يُصدَّر مباشرة من الهند إلى جميع أنحاء العالم.',
    'footer.badge.india': 'صنع في الهند',
    'footer.badge.custom': 'مشاريع خاصة',
    'footer.badge.global': 'توريد عالمي',
    'footer.social': 'تابعنا',
    'footer.col.explore': 'استكشف',
    'footer.col.care': 'الطلبات والدعم',
    'footer.col.markets': 'الأسواق العالمية',
    'footer.col.connect': 'تواصل معنا',
    'footer.markets.note': 'تصدير مؤمّن من الباب إلى الباب مع وثائق التخليص الجمركي والعينات.',
    'footer.payments.label': 'طرق الدفع المقبولة',
    'footer.contact.intro': 'هل لديك فكرة منتج أو استفسار تصدير؟ تواصل مع فريق الاستوديو.',
    'footer.contact.mobile': 'الهاتف / واتساب',
    'footer.contact.email': 'مكتب التصدير',
    'footer.contact.studio': 'استوديو الإنتاج',
    'footer.contact.location': 'بادوهي، أوتار براديش، الهند',
    'footer.newsletter.title': 'تحديثات المجموعات والتجارة',
    'footer.newsletter.placeholder': 'أدخل بريدك الإلكتروني',
    'footer.newsletter.cta': 'اشترك',
    'footer.newsletter.done': 'تم الاشتراك بنجاح — شكراً لك!',
    'footer.legal.privacy': 'سياسة الخصوصية',
    'footer.legal.terms': 'الشروط والأحكام',
    'footer.copyright': '© 2026 Soft Steps Carpets & Rugs. جميع الحقوق محفوظة.',
    'footer.credit': 'تصميم وتطوير',
    'footer.lang': 'اللغة',
    'cookie.eyebrow': 'الخصوصية',
    'cookie.title': 'نحن نحترم خصوصيتك',
    'cookie.desc': 'نستخدم ملفات تعريف الارتباط الأساسية لتشغيل الموقع وإحصائيات مجهولة اختيارية لتحسين تجربتك.',
    'cookie.policy': 'سياسة الخصوصية',
    'cookie.accept': 'قبول',
    'cookie.decline': 'رفض',
    'cookie.settings': 'الخصوصية',
  },
  hi: {
    'announce.tagline': 'भारत में हस्तनिर्मित',
    'announce.worldwide': 'दुनिया भर में डिलीवरी',
    'nav.home': 'होम',
    'nav.shop': 'कालीन देखें',
    'nav.story': 'हमारी कहानी',
    'nav.contact': 'संपर्क',
    'nav.track': 'ऑर्डर ट्रैक करें',
    'nav.orders': 'मेरे ऑर्डर',
    'nav.collections': 'कलेक्शन',
    'nav.categories': 'श्रेणियाँ',
    'nav.enquiry': 'प्रोजेक्ट पूछताछ',
    'nav.custom': 'कस्टम आवश्यकता',
    'nav.login': 'लॉगिन',
    'footer.trust1.title': 'भदोही की हस्तकला',
    'footer.trust1.sub': 'भारत की कालीन राजधानी',
    'footer.trust2.title': 'ग्लोबल एक्सपोर्ट',
    'footer.trust2.sub': 'इंश्योर्ड एयर और सी शिपिंग',
    'footer.trust3.title': 'सुरक्षित भुगतान',
    'footer.trust3.sub': 'कार्ड, UPI और Razorpay SSL',
    'footer.trust4.title': 'ट्रेड और होटल प्रोजेक्ट',
    'footer.trust4.sub': 'आर्किटेक्ट व डिज़ाइनरों के लिए',
    'footer.cta.eyebrow': 'Soft Steps Carpets & Rugs',
    'footer.cta.title1': 'आपके स्थान के लिए निर्मित।',
    'footer.cta.title2': 'सदा के लिए बना।',
    'footer.cta.desc': 'हस्तनिर्मित लग्ज़री कालीन से लेकर कस्टम एक्सपोर्ट निर्माण तक, हम 40+ देशों के घरों, होटलों और डिज़ाइनरों के साथ काम करते हैं।',
    'footer.cta.btn1': 'कस्टम प्रोजेक्ट विवरण भेजें',
    'footer.cta.btn2': 'कॉल करें +91 70071 31072',
    'footer.brand.desc': 'प्रीमियम सामग्री और उत्कृष्ट कारीगरी से बने कालीन — भारत से सीधे दुनिया भर के घरों और होटलों के लिए।',
    'footer.badge.india': 'मेड इन इंडिया',
    'footer.badge.custom': 'कस्टम प्रोजेक्ट्स',
    'footer.badge.global': 'ग्लोबल सप्लाई',
    'footer.social': 'फ़ॉलो करें',
    'footer.col.explore': 'एक्सप्लोर करें',
    'footer.col.care': 'ऑर्डर और सहायता',
    'footer.col.markets': 'वैश्विक बाज़ार',
    'footer.col.connect': 'संपर्क करें',
    'footer.markets.note': 'कस्टम दस्तावेज़ व सैंपल किट के साथ डोर-टू-डोर सुरक्षित निर्यात।',
    'footer.payments.label': 'स्वीकृत भुगतान',
    'footer.contact.intro': 'कोई उत्पाद विचार, थोक ऑर्डर या निर्यात पूछताछ है? हमारी टीम से जुड़ें।',
    'footer.contact.mobile': 'मोबाइल / व्हाट्सएप',
    'footer.contact.email': 'एक्सपोर्ट डेस्क',
    'footer.contact.studio': 'उत्पादन स्टूडियो',
    'footer.contact.location': 'भदोही, उत्तर प्रदेश, भारत',
    'footer.newsletter.title': 'नए कलेक्शन और ट्रेड अपडेट',
    'footer.newsletter.placeholder': 'अपना ईमेल पता लिखें',
    'footer.newsletter.cta': 'सब्सक्राइब',
    'footer.newsletter.done': 'सदस्यता सफल — धन्यवाद!',
    'footer.legal.privacy': 'गोपनीयता नीति',
    'footer.legal.terms': 'नियम और शर्तें',
    'footer.copyright': '© 2026 Soft Steps Carpets & Rugs. सर्वाधिकार सुरक्षित।',
    'footer.credit': 'डिज़ाइन और विकास',
    'footer.lang': 'भाषा',
    'cookie.eyebrow': 'गोपनीयता',
    'cookie.title': 'हम आपकी गोपनीयता का सम्मान करते हैं',
    'cookie.desc': 'साइट को सुचारू रखने के लिए हम आवश्यक कुकीज़ और अनुभव बेहतर बनाने हेतु वैकल्पिक अनाम एनालिटिक्स का उपयोग करते हैं।',
    'cookie.policy': 'गोपनीयता नीति',
    'cookie.accept': 'स्वीकार करें',
    'cookie.decline': 'अस्वीकार करें',
    'cookie.settings': 'गोपनीयता',
  },
};

const STORAGE_KEY = 'softsteps.locale.v1';

/**
 * Lightweight, zero-dependency, SSR-safe i18n service supporting 6 global buyer
 * languages (English, French, German, Spanish, Arabic RTL, and Hindi).
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly platformId = inject(PLATFORM_ID);
  readonly locales = SUPPORTED_LOCALES;
  readonly currentLocale = signal<SupportedLocale>(this.loadInitialLocale());

  readonly activeOption = computed(
    () => SUPPORTED_LOCALES.find(l => l.code === this.currentLocale()) ?? SUPPORTED_LOCALES[0],
  );
  readonly isRtl = computed(() => this.activeOption().dir === 'rtl');

  constructor() {
    this.applyDocumentAttributes(this.currentLocale());
  }

  setLocale(code: SupportedLocale): void {
    if (!TRANSLATIONS[code]) return;
    this.currentLocale.set(code);
    this.applyDocumentAttributes(code);

    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem(STORAGE_KEY, code);
      } catch {
        // ignore storage errors
      }
    }
  }

  t(key: string): string {
    const locale = this.currentLocale();
    return TRANSLATIONS[locale]?.[key] ?? TRANSLATIONS.en[key] ?? key;
  }

  private loadInitialLocale(): SupportedLocale {
    if (!isPlatformBrowser(this.platformId)) return 'en';
    try {
      // 1. Respect explicit user selection saved from header/footer switcher
      const saved = localStorage.getItem(STORAGE_KEY) as SupportedLocale | null;
      if (saved && TRANSLATIONS[saved]) return saved;

      // 2. Automatically detect visitor's browser language on first visit
      const candidates = [...(navigator.languages ?? []), navigator.language].filter(Boolean);
      for (const raw of candidates) {
        const base = raw.toLowerCase().split(/[-_]/)[0] as SupportedLocale;
        if (TRANSLATIONS[base]) {
          return base;
        }
      }
    } catch {
      // ignore storage/navigator errors
    }
    return 'en';
  }

  private applyDocumentAttributes(code: SupportedLocale): void {
    if (!isPlatformBrowser(this.platformId) || typeof document === 'undefined') return;
    const opt = SUPPORTED_LOCALES.find(l => l.code === code) ?? SUPPORTED_LOCALES[0];
    document.documentElement.lang = opt.code;
    document.documentElement.dir = opt.dir;
  }
}
