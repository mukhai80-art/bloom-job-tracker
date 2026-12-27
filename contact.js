const part = encodeURIComponent;

// WhatsApp needs the country code and nothing but digits.
// Numbers written the local way (012-345 6789) are taken as Malaysian
export function whatsapp(phone) {
  let s = (phone || "").replace(/[^\d+]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  else if (s.startsWith("00")) s = s.slice(2);
  else if (s.startsWith("0")) s = "60" + s.slice(1);
  else if (/^1\d{8,9}$/.test(s)) s = "60" + s;
  s = s.replace(/\D/g, "").replace(/^600/, "60");
  return /^\d{8,15}$/.test(s) ? s : "";
}
// Without a number WhatsApp asks who to send it to
export const chatLink = (phone, text = "") =>
  "https://wa.me/" + whatsapp(phone) + (text && "?text=" + part(text));

// Phones open their mail app. Many computers have none set up, so they open Gmail
export const onPhone = () => matchMedia("(pointer: coarse)").matches;
export const mailLink = (to = "", subject = "", body = "") =>
  onPhone()
    ? "mailto:" +
      part(to).replace("%40", "@") +
      (subject &&
        "?subject=" +
          part(subject) +
          "&body=" +
          part(body.replace(/\n/g, "\r\n")))
    : "https://mail.google.com/mail/?view=cm&fs=1&to=" +
      part(to) +
      (subject && "&su=" + part(subject) + "&body=" + part(body));
