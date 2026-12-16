import LiveMark from "./LiveMark";

/* Coming from another GRAAS page, or going back, is not "opening the site": no opening screen then.
   The timer makes sure it can only ever play once per page load. */
const SKIP = `try{var d=document,h=d.documentElement,n=performance.getEntriesByType("navigation")[0],t=n&&n.type;
if(t==="back_forward"||(t!=="reload"&&d.referrer.indexOf(location.origin+"/")===0))h.setAttribute("data-opened","");
else setTimeout(function(){h.setAttribute("data-opened","")},4000)}catch(e){}`;

/**
 * The opening screen on phones and tablets: from plain white the logo builds itself in full colour, then the page is
 * there (about 1.7 seconds in all). The page loads underneath meanwhile. Only HTML and CSS: it starts with the first
 * thing the phone paints and goes away by itself even if no script ever runs. Styles in src/app/splash.css.
 */
export default function Splash() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SKIP }} />
      <div className="splash" aria-hidden="true" style={{ display: "none" }}>
        <LiveMark motion="rise" className="splash-mark" />
        <span className="splash-name" />
      </div>
    </>
  );
}
