import { useEffect, useRef, useState } from "react";
import logo from "../images/Logo.png";
import RoleChoiceCards from "./common/RoleChoiceCards.jsx";
import { VENDOR_TYPES } from "./common/vendorTypes.js";
import { authApi } from "../../services/api.js";

function getAuthPath(path, role, vendorType, returnTo) {
  const params = new URLSearchParams({ role });
  if (role === "Vendor" && vendorType) params.set("vendorType", vendorType);
  if (returnTo) params.set("returnTo", returnTo);
  return `${path}?${params.toString()}`;
}

function getSafeReturnPath(value) {
  if (!value) return "";

  try {
    const destination = new URL(value, window.location.origin);
    if (
      destination.origin !== window.location.origin ||
      !(destination.pathname.startsWith("/farm/") || destination.pathname === "/buyer")
    ) {
      return "";
    }
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return "";
  }
}

export default function Register() {
  const [registerParams] = useState(() => new URLSearchParams(window.location.search));
  const requestedRole = registerParams.get("role");
  const requestedVendorType = registerParams.get("vendorType");
  const returnTo = getSafeReturnPath(registerParams.get("returnTo"));
  const initialRole =
    requestedRole === "Buyer"
      ? "Vendor"
      : ["Farmer", "Vendor", "Agent", "Tenant Farmer", "Landowner"].includes(requestedRole)
        ? requestedRole
        : "Farmer";
  const [formData, setFormData] = useState({
    fullName: "",
    role: initialRole,
    vendorType: VENDOR_TYPES.includes(requestedVendorType)
      ? requestedVendorType
      : requestedRole === "Buyer"
        ? "Produce Buyer"
        : "",
    mobile: "",
    email: "",
    state: "",
    district: "",
    mandal: "",
    village: "",
  });

  const [message, setMessage] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [otpDigits, setOtpDigits] = useState(Array(6).fill(""));
  const otp = otpDigits.join("");
  const otpInputRefs = useRef([]);
  const [otpSent, setOtpSent] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);

  useEffect(() => {
    if (window.location.search || window.location.hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (resendCountdown <= 0) return undefined;

    const timerId = window.setTimeout(() => {
      setResendCountdown((current) => Math.max(current - 1, 0));
    }, 1000);

    return () => window.clearTimeout(timerId);
  }, [resendCountdown]);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
    if (e.target.name === "mobile") {
      setOtpDigits(Array(6).fill(""));
      setOtpSent(false);
      setResendCountdown(0);
    }
    setMessage("");
  };

  function handleOtpChange(index, value) {
    const digits = value.replace(/\D/g, "").slice(0, 6 - index).split("");
    setMessage("");

    if (digits.length === 0) {
      setOtpDigits((current) =>
        current.map((digit, digitIndex) => (digitIndex === index ? "" : digit))
      );
      return;
    }

    setOtpDigits((current) => {
      const updated = [...current];
      digits.forEach((digit, offset) => {
        updated[index + offset] = digit;
      });
      return updated;
    });

    const nextIndex = index + digits.length;
    if (nextIndex < otpInputRefs.current.length) {
      otpInputRefs.current[nextIndex]?.focus();
    }
  }

  function handleOtpPaste(index, event) {
    const digits = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6 - index)
      .split("");
    if (digits.length === 0) return;

    event.preventDefault();
    setMessage("");
    setOtpDigits((current) => {
      const updated = [...current];
      digits.forEach((digit, offset) => {
        updated[index + offset] = digit;
      });
      return updated;
    });

    const nextIndex = index + digits.length;
    if (nextIndex < otpInputRefs.current.length) {
      otpInputRefs.current[nextIndex]?.focus();
    }
  }

  function handleOtpKeyDown(index, event) {
    if (event.key === "Backspace" && !otpDigits[index] && index > 0) {
      event.preventDefault();
      setOtpDigits((current) =>
        current.map((digit, digitIndex) => (digitIndex === index - 1 ? "" : digit))
      );
      otpInputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  }

  const handleRoleChoice = (role) => {
    setFormData((current) => ({
      ...current,
      role,
      vendorType: role === "Vendor" ? current.vendorType : "",
    }));
    setMessage("");
  };

  const handleGetOTP = async () => {
    if (!/^[6-9]\d{9}$/.test(formData.mobile)) {
      setMessage("Please enter a valid 10-digit mobile number.");
      return;
    }

    setMessage("");
    setResendCountdown(30);
    try {
      await authApi.sendOtp(formData.mobile);
      setOtpDigits(Array(6).fill(""));
      setOtpSent(true);
    } catch (err) {
      setResendCountdown(0);
      setOtpSent(false);
      setMessage(err?.message || "Unable to send OTP. Please try again.");
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();

    if (!otpSent || otp.length !== 6) {
      setMessage("Please enter the 6-digit OTP sent to your mobile number.");
      return;
    }

    if (!agreed) {
      setMessage("Please accept the Terms and Conditions.");
      return;
    }

    try {
      setMessage("");
      const res = await authApi.register({
        ...formData,
        otp,
        vendorTypes: formData.role === "Vendor" ? [formData.vendorType] : [],
      });
      const backendUser = res?.data;
      if (!backendUser) {
        throw new Error(res?.message || "Registration failed. Please try again.");
      }

      const params = new URLSearchParams({
        registered: "1",
        mobile: formData.mobile,
      });
      if (formData.role) params.set("role", formData.role);
      const registeredVendorType = backendUser.vendorType || formData.vendorType;
      if (formData.role === "Vendor" && registeredVendorType) {
        params.set("vendorType", registeredVendorType);
      }
      if (returnTo) params.set("returnTo", returnTo);

      window.location.assign(`/login?${params.toString()}`);
    } catch (error) {
      console.error("Could not complete registration.", error);
      setMessage(
        error?.message || "Unable to register your account. Please verify your details and try again."
      );
    }
  };

  const addressFields = [
    { name: "state", label: "State", autoComplete: "address-level1" },
    { name: "district", label: "District", autoComplete: "address-level2" },
    { name: "mandal", label: "Mandal", autoComplete: "address-level3" },
    { name: "village", label: "Village", autoComplete: "address-level3" },
  ];

  return (
    <div className="min-h-screen bg-[#f7f9fb] px-4 py-10 md:px-8">
      <div className="mx-auto max-w-xl rounded-2xl border border-[#e1e7ed] bg-white px-6 py-8 shadow-[0_8px_24px_rgba(27,45,65,0.08)] sm:px-10 sm:py-10">
        <div className="mb-7 text-center">
          <img
            alt="Raithanna"
            className="mx-auto h-16 w-40 object-contain"
            src={logo}
          />
          <h1 className="mt-5 text-3xl font-bold text-gray-900">
            Join Raithanna
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Connect with farming services and opportunities.
          </p>
        </div>

        <form onSubmit={handleRegister} className="space-y-5">
          <RoleChoiceCards
            selectedRole={formData.role}
            onRoleChange={handleRoleChoice}
            prompt="I am joining as:"
          />

          {formData.role === "Vendor" && (
            <div>
              <label
                className="mb-1.5 block text-sm font-semibold text-gray-800"
                htmlFor="register-vendor-type"
              >
                Vendor Type <span className="text-black">*</span>
              </label>
              <select
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-100"
                id="register-vendor-type"
                name="vendorType"
                onChange={handleChange}
                required
                value={formData.vendorType}
              >
                <option disabled value="">
                  Select a vendor type
                </option>
                {VENDOR_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              className="mb-1.5 block text-sm font-semibold text-gray-800"
              htmlFor="register-full-name"
            >
              Name <span className="text-black">*</span>
            </label>
            <input
              autoComplete="name"
              className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none transition placeholder:text-gray-400 focus:border-green-600 focus:ring-2 focus:ring-green-100"
              id="register-full-name"
              name="fullName"
              onChange={handleChange}
              placeholder="e.g. Ramesh Kumar"
              required
              type="text"
              value={formData.fullName}
            />
          </div>

          <div>
            <label
              className="mb-1.5 block text-sm font-semibold text-gray-800"
              htmlFor="register-mobile"
            >
              Mobile Number <span className="text-black">*</span>
            </label>
            <div className="flex gap-2">
              <span className="flex items-center rounded-lg border border-gray-300 bg-gray-50 px-3 text-sm text-gray-600">
                +91
              </span>
              <input
                autoComplete="tel-national"
                className="min-w-0 flex-1 rounded-lg border border-gray-300 px-4 py-3 outline-none transition placeholder:text-gray-400 focus:border-green-600 focus:ring-2 focus:ring-green-100"
                id="register-mobile"
                inputMode="numeric"
                maxLength={10}
                name="mobile"
                onChange={handleChange}
                pattern="[6-9][0-9]{9}"
                placeholder="10-digit mobile number"
                required
                type="tel"
                value={formData.mobile}
              />
              <button
                className="shrink-0 rounded-lg border border-green-700 px-4 py-3 font-semibold text-green-700 transition hover:bg-green-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={resendCountdown > 0}
                onClick={handleGetOTP}
                type="button"
              >
                {otpSent
                  ? resendCountdown > 0
                    ? `Resend OTP in ${resendCountdown}s`
                    : "Resend OTP"
                  : "Get OTP"}
              </button>
            </div>
          </div>

          {otpSent && (
            <div>
              <label
                className="mb-1.5 block text-sm font-semibold text-gray-800"
                htmlFor="register-otp"
              >
                Enter OTP <span className="text-black">*</span>
              </label>
              <div className="grid grid-cols-6 gap-2">
                {otpDigits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(element) => {
                      otpInputRefs.current[index] = element;
                    }}
                    aria-label={`OTP digit ${index + 1}`}
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    className="min-w-0 rounded-lg border border-gray-300 px-2 py-3 text-center text-lg outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-100"
                    id={index === 0 ? "register-otp" : undefined}
                    inputMode="numeric"
                    maxLength={1}
                    onChange={(event) => handleOtpChange(index, event.target.value)}
                    onKeyDown={(event) => handleOtpKeyDown(index, event)}
                    onPaste={(event) => handleOtpPaste(index, event)}
                    required={index === 0}
                    type="text"
                    value={digit}
                  />
                ))}
              </div>
            </div>
          )}

          <div>
            <label
              className="mb-1.5 block text-sm font-semibold text-gray-800"
              htmlFor="register-email"
            >
              Email Address <span className="text-gray-500">(optional)</span>
            </label>
            <input
              autoComplete="email"
              className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none transition placeholder:text-gray-400 focus:border-green-600 focus:ring-2 focus:ring-green-100"
              id="register-email"
              name="email"
              onChange={handleChange}
              placeholder="name@example.com"
              type="email"
              value={formData.email}
            />
          </div>

          {addressFields.map(({ name, label, autoComplete }) => (
            <div key={name}>
              <label
                className="mb-1.5 block text-sm font-semibold text-gray-800"
                htmlFor={`register-${name}`}
              >
                {label} <span className="text-black">*</span>
              </label>
              <input
                autoComplete={autoComplete}
                className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none transition placeholder:text-gray-400 focus:border-green-600 focus:ring-2 focus:ring-green-100"
                id={`register-${name}`}
                name={name}
                onChange={handleChange}
                placeholder={`Enter your ${name}`}
                required
                type="text"
                value={formData[name]}
              />
            </div>
          ))}

          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-1 h-4 w-4 accent-green-700"
            />
            <span className="text-sm leading-5 text-gray-600">
              I agree to the{" "}
              <a
                href="#terms"
                className="font-medium text-green-700 hover:underline"
              >
                Terms and Conditions
              </a>{" "}
              and Privacy Policy.
            </span>
          </label>

          {message && (
            <p className="rounded-lg bg-green-50 px-3 py-2 text-center text-sm text-green-700">
              {message}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-lg bg-green-700 py-3.5 font-semibold text-white shadow-md transition hover:bg-green-800"
          >
            Create Account
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-600">
          Already have an account?{" "}
          <a
            href={getAuthPath("/login", formData.role, formData.vendorType, returnTo)}
            className="font-semibold text-green-700 hover:underline"
          >
            Login
          </a>
        </p>

        <div className="mt-3 text-center">
          <a
            href="/"
            className="text-sm text-gray-500 transition hover:text-green-700"
          >
            ← Back to Home
          </a>
        </div>
      </div>
    </div>
  );
}