const E164_PATTERN = /^\+[1-9]\d{7,14}$/;
const KENYAN_PATTERN = /^\+254[17]\d{8}$/;

export const COUNTRY_CODE_REQUIRED_MESSAGE =
  "Include your country code starting with + (e.g. +254712345678).";

export function validatePhoneNumber(value) {
  if (typeof value !== "string" || value.length === 0) {
    return { isValid: false, error: "Enter a phone number." };
  }

  const phone = value;
  if (!phone.startsWith("+") || phone.startsWith("0")) {
    return { isValid: false, error: COUNTRY_CODE_REQUIRED_MESSAGE };
  }
  if (!E164_PATTERN.test(phone) || phone !== phone.trim()) {
    return {
      isValid: false,
      error: "Enter a valid international phone number in E.164 format (8-15 digits after +).",
    };
  }
  if (phone.startsWith("+254") && !KENYAN_PATTERN.test(phone)) {
    return {
      isValid: false,
      error: "Kenyan numbers must be +254 followed by 9 digits beginning with 1 or 7.",
    };
  }

  return { isValid: true, error: "" };
}
