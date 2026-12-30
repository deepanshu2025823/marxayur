import Script from "next/script";
import { getLocations, getMenus } from "@/lib/cms";
import { getSetting } from "@/lib/settings";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { BottomNav } from "@/components/site/BottomNav";
import { AnnouncementPopup, InjectHtml, PreloaderOff, PwaInstall, WhatsAppFloat } from "@/components/site/Widgets";

export const revalidate = 3600;

export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const [g, seo, pwa, menus, locations] = await Promise.all([getSetting("general"), getSetting("seo.global"), getSetting("pwa"), getMenus(), getLocations()]);
  const branches = locations.map((l) => ({
    slug: l.slug,
    shortName: l.shortName,
    shortAddress: l.shortAddress,
    address: l.address,
    landline: l.landline,
    mobile: l.mobile,
    whatsapp: l.whatsapp,
    pageHref: l.pageHref,
  }));
  return (
    <>
      {g.preloader && (
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(sessionStorage.getItem("ma-seen"))document.documentElement.classList.add("ma-seen");sessionStorage.setItem("ma-seen","1")}catch(e){}`,
          }}
        />
      )}
      {g.preloader && (
        <div id="ma-preloader" aria-hidden="true">
          <span className="ring" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo.webp" alt="" width={96} height={96} className="leaf rounded-full" fetchPriority="high" />
        </div>
      )}
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-brand-700 focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      {g.topBar.enabled && g.topBar.text && (
        <div className="bg-maroon-900 px-4 py-2 text-center text-sm font-medium text-gold-100">
          {g.topBar.link ? (
            <a href={g.topBar.link} className="underline-offset-2 hover:underline">
              {g.topBar.text}
            </a>
          ) : (
            g.topBar.text
          )}
        </div>
      )}
      <Header nav={menus.header} branches={branches} logo={g.logo} logoAlt={g.logoAlt} siteName={g.siteName} cta={g.headerCta} consultTitle={g.consultTitle} />
      <main id="main">
        {children}
      </main>
      <Footer g={g} quick={menus.footer} legal={menus.legal} locations={locations} />
      {/* room for the mobile bottom bar, in the footer colour so no white strip shows */}
      <div aria-hidden="true" className="h-20 bg-brand-600 lg:hidden" />
      {menus.bottom.length > 0 && <BottomNav items={menus.bottom} />}
      {g.whatsappFloat && <WhatsAppFloat branches={branches} />}
      <PwaInstall enabled={pwa.installPrompt} appName={pwa.shortName} />
      <PreloaderOff />
      {g.popup.enabled && g.popup.image && <AnnouncementPopup image={g.popup.image} alt={g.popup.alt} link={g.popup.link} until={g.popup.until} />}

      {seo.gtmId && (
        <Script id="gtm" strategy="afterInteractive">{`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${seo.gtmId.replace(/[^A-Z0-9-]/gi, "")}');`}</Script>
      )}
      {seo.gaId && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(seo.gaId)}`} strategy="afterInteractive" />
          <Script id="ga" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${seo.gaId.replace(/[^A-Z0-9-]/gi, "")}');`}</Script>
        </>
      )}
      {seo.fbPixelId && (
        <Script id="fbp" strategy="lazyOnload">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${seo.fbPixelId.replace(/\D/g, "")}');fbq('track','PageView');`}</Script>
      )}
      {seo.headScripts && <InjectHtml html={seo.headScripts} target="head" />}
      {seo.bodyScripts && <InjectHtml html={seo.bodyScripts} target="body" />}
    </>
  );
}
