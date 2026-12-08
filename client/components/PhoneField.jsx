"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { COUNTRY_CODE_REQUIRED_MESSAGE, validatePhoneNumber } from "../src/utils/phoneValidator.js";

const countryCodes = [
  { value: "+254", label: "Kenya (+254)" },
  { value: "+255", label: "Tanzania (+255)" },
  { value: "+256", label: "Uganda (+256)" },
  { value: "+44", label: "UK (+44)" },
  { value: "+1", label: "US / Canada (+1)" },
  { value: "+971", label: "UAE (+971)" },
  { value: "other", label: "Other (+)" },
];

function countryForPhone(phone) {
  if (!phone) return "+254";
  return countryCodes
    .filter((country) => country.value !== "other" && phone.startsWith(country.value))
    .sort((left, right) => right.value.length - left.value.length)[0]?.value || "other";
}

function subscriberForPhone(phone, code) {
  return code === "other" ? phone : phone.slice(code.length);
}

export default function PhoneField({
  id,
  label = "Phone number",
  value,
  onChange,
  required = false,
  error = "",
  autoComplete = "tel",
}) {
  const initialCode = countryForPhone(value || "");
  const [countryCode, setCountryCode] = useState(initialCode);
  const [subscriber, setSubscriber] = useState(subscriberForPhone(value || "", initialCode));
  const [touched, setTouched] = useState(false);
  const lastEmittedValue = useRef(value || "");

  useEffect(() => {
    if (value === lastEmittedValue.current) return;
    lastEmittedValue.current = value || "";
    if (!value) {
      setSubscriber("");
      return;
    }
    const nextCode = countryForPhone(value);
    setCountryCode(nextCode);
    setSubscriber(subscriberForPhone(value, nextCode));
  }, [value]);

  const emit = (nextValue) => {
    lastEmittedValue.current = nextValue;
    onChange(nextValue);
  };
  const validation = countryCode === "+254" && subscriber.startsWith("0")
    ? { isValid: false, error: COUNTRY_CODE_REQUIRED_MESSAGE }
    : validatePhoneNumber(value || "");
  const hasValue = Boolean(value);
  const showFeedback = touched || hasValue || Boolean(error);
  const message = !validation.isValid && error
    ? error
    : hasValue ? validation.error : required && touched ? "Enter a phone number." : "";
  const isValid = hasValue && validation.isValid;
  const hasFeedback = Boolean(message) || isValid;
  const otherSelected = countryCode === "other";

  return (
    <div className="phone-field">
      <label className="phone-field-label" htmlFor={id}>{label}{required ? " *" : ""}</label>
      <div className="phone-field-control">
        <select
          aria-label={`${label} country calling code`}
          className="field phone-country-code"
          value={countryCode}
          onChange={(event) => {
            const nextCode = event.target.value;
            setCountryCode(nextCode);
            setSubscriber("");
            emit("");
            setTouched(true);
          }}
        >
          {countryCodes.map((country) => (
            <option key={country.value} value={country.value}>{country.label}</option>
          ))}
        </select>
        <input
          id={id}
          className="field phone-number-input"
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          value={subscriber}
          required={required}
          aria-invalid={Boolean(message)}
          aria-describedby={hasFeedback ? `${id}-feedback` : undefined}
          maxLength={otherSelected ? 16 : 15 - (countryCode.length - 1)}
          placeholder={otherSelected ? "+33..." : countryCode === "+254" ? "712345678" : "Phone number"}
          onBlur={() => setTouched(true)}
          onChange={(event) => {
            const nextSubscriber = otherSelected
              ? event.target.value.replace(/[\s()-]/g, "")
              : event.target.value.replace(/\D/g, "");
            setSubscriber(nextSubscriber);
            emit(otherSelected ? nextSubscriber : `${countryCode}${nextSubscriber}`);
          }}
        />
      </div>
      {showFeedback && message && (
        <p id={`${id}-feedback`} className="phone-field-feedback is-invalid" role="status">
          <AlertTriangle size={14} aria-hidden="true" />{message}
        </p>
      )}
      {showFeedback && !message && isValid && (
        <p id={`${id}-feedback`} className="phone-field-feedback is-valid" role="status">
          <CheckCircle2 size={14} aria-hidden="true" />Valid international number
        </p>
      )}
    </div>
  );
}
