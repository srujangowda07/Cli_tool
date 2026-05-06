import axios from "axios";
import * as cheerio from "cheerio";

export async function fetchWebsiteContent({ url }) {
  try {
    let fetchUrl = url;

    if (!fetchUrl.startsWith("http")) {
      fetchUrl = "https://" + fetchUrl;
    }

    const { data } = await axios.get(fetchUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
      timeout: 20000,
    });

    const $ = cheerio.load(data);

    // Remove only heavy/noisy elements
    $("noscript, iframe, video, audio").remove();

    const cleanText = (text) => {
      return text?.replace(/\s+/g, " ")?.replace(/\n/g, " ")?.trim();
    };

    const extractUniqueTexts = (elements, limit = 10) => {
      const results = [];

      elements.each((_, el) => {
        const text = cleanText($(el).text());

        if (
          text &&
          text.length > 2 &&
          text.length < 120 &&
          !results.includes(text)
        ) {
          results.push(text);
        }
      });

      return results.slice(0, limit);
    };

    // Title
    const title = cleanText($("title").text());

    // Navbar
    const navbarLinks = extractUniqueTexts(
      $('nav a, header a, .navbar a, [role="navigation"] a'),
      12,
    );

    // Hero
    const heroHeading = cleanText($("h1").first().text()) || "";

    const heroSubheading =
      cleanText($("h1").first().parent().find("p").first().text()) || "";

    // Buttons / CTAs
    const ctas = extractUniqueTexts(
      $('button, a[class*="btn"], a[class*="button"]'),
      10,
    );

    // Section headings
    const sectionHeadings = extractUniqueTexts($("h2, h3"), 12);

    // Footer
    const footerLinks = extractUniqueTexts(
      $("footer a, footer h3, footer h4"),
      15,
    );

    // Theme hints
    const bodyClass = $("body").attr("class") || "";

    let designHints = [];

    const pageText = cleanText($("body").text())?.toLowerCase() || "";

    if (
      pageText.includes("course") ||
      pageText.includes("student") ||
      pageText.includes("curriculum") ||
      pageText.includes("learn")
    ) {
      designHints.push("edtech");
    }

    if (
      pageText.includes("finance") ||
      pageText.includes("bank") ||
      pageText.includes("investment")
    ) {
      designHints.push("fintech");
    }

    if (
      pageText.includes("dashboard") ||
      pageText.includes("analytics") ||
      pageText.includes("metrics")
    ) {
      designHints.push("dashboard");
    }

    if (
      pageText.includes("shop") ||
      pageText.includes("cart") ||
      pageText.includes("product")
    ) {
      designHints.push("ecommerce");
    }

    if (pageText.includes("portfolio") || pageText.includes("projects")) {
      designHints.push("portfolio");
    }

    // Layout hints
    const hasManyCards = $('[class*="card"]').length > 5;

    const hasGridLayout = $('[class*="grid"]').length > 3;

    const hasDarkTheme = bodyClass.toLowerCase().includes("dark");

    const summary = {
      title,

      navbar: navbarLinks,

      hero: {
        heading: heroHeading,
        subheading: heroSubheading,
      },

      sections: sectionHeadings,

      ctas,

      footer: footerLinks,

      layoutHints: {
        cardHeavy: hasManyCards,
        gridHeavy: hasGridLayout,
        darkTheme: hasDarkTheme,
      },

      designHints,
    };

    return JSON.stringify(summary, null, 2);
  } catch (error) {
    return JSON.stringify({
      error: true,
      message: error.message,
      url,
    });
  }
}
