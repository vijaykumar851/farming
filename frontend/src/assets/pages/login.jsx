import { useEffect, useRef, useState } from "react";
import logo from "../images/Logo.png";
import RoleChoiceCards from "./common/RoleChoiceCards.jsx";
import { getVendorDestination, VENDOR_TYPES } from "./common/vendorTypes.js";
import { authApi } from "../../services/api.js";
import { setCurrentUser } from "../../services/authSession.js";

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
      !(
        destination.pathname.startsWith("/farm/") ||
        destination.pathname === "/crop-help-progress" ||
        destination.pathname === "/buyer" ||
        destination.pathname === "/agent" ||
        destination.pathname.startsWith("/agent/")
      )
    ) {
      return "";
    }
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch {
    return "";
  }
}

function getRegisteredVendorTypes(authData) {
  const types = Array.isArray(authData?.vendorTypes) ? authData.vendorTypes : [];
  const merged = authData?.vendorType ? [...types, authData.vendorType] : types;
  return [...new Set(merged.map((t) => String(t || "").trim()).filter(Boolean))];
}

function getDashboardDestination(authData, selectedRole, selectedVendorType, returnTo) {
  const registeredRole = String(authData?.role || "").trim();
  const registeredVendorTypes = getRegisteredVendorTypes(authData);

  if (returnTo) {
    if (
      returnTo === "/crop-help-progress" &&
      registeredRole === "Farmer"
    ) {
      return returnTo;
    }
    if (returnTo.startsWith("/farm/")) {
      return returnTo;
    }
    if (
      (returnTo === "/agent" || returnTo.startsWith("/agent/")) &&
      registeredRole.toLowerCase() === "agent"
    ) {
      return returnTo;
    }
    if (
      returnTo === "/buyer" &&
      (registeredRole === "Buyer" ||
        (registeredRole === "Vendor" && registeredVendorTypes.includes("Produce Buyer")))
    ) {
      return returnTo;
    }
  }

  switch (registeredRole) {
    case "Tenant Farmer":
      return "/tenant-farmer";
    case "Landowner":
      return "/landlord";
    case "Farmer":
      return "/farmer";
    case "Agent":
      return "/agent";
    case "Buyer":
      return "/buyer";
    case "Agricultural Expert":
    case "Agriculture Expert":
      return "/agricultural-expert";
    case "Vendor": {
      const targetVendorType =
        selectedRole === "Vendor" &&
        selectedVendorType &&
        registeredVendorTypes.includes(selectedVendorType)
          ? selectedVendorType
          : authData?.vendorType || registeredVendorTypes[0] || "";
      return getVendorDestination(targetVendorType);
    }
    default:
      return "/";
  }
}

export default function Login() {
  const [loginParams] = useState(() => new URLSearchParams(window.location.search));
  const requestedRole = loginParams.get("role");
  const requestedVendorType = loginParams.get("vendorType");
  const returnTo = getSafeReturnPath(loginParams.get("returnTo"));
  const registeredNotice = loginParams.get("registered") === "1";

  const [mobile, setMobile] = useState(() => loginParams.get("mobile") || "");
  const [otpDigits, setOtpDigits] = useState(Array(6).fill(""));
  const otp = otpDigits.join("");
  const otpInputRefs = useRef([]);
  const [otpSent, setOtpSent] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUnregistered, setIsUnregistered] = useState(false);
  const [showRegisteredPopup, setShowRegisteredPopup] = useState(registeredNotice);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const initialRole =
    requestedRole === "Buyer"
      ? "Vendor"
      : ["Farmer", "Vendor", "Agent", "Tenant Farmer", "Landowner"].includes(requestedRole)
        ? requestedRole
        : "Farmer";
  const [role, setRole] = useState(initialRole);
  const [vendorType, setVendorType] = useState(
    VENDOR_TYPES.includes(requestedVendorType)
      ? requestedVendorType
      : requestedRole === "Buyer"
        ? "Produce Buyer"
        : ""
  );

  useEffect(() => {
    if (window.location.search || window.location.hash) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (!showRegisteredPopup) return undefined;

    const timerId = window.setTimeout(() => {
      setShowRegisteredPopup(false);
    }, 6000);

    return () => window.clearTimeout(timerId);
  }, [showRegisteredPopup]);

  useEffect(() => {
    if (resendCountdown <= 0) return undefined;

    const timerId = window.setTimeout(() => {
      setResendCountdown((current) => Math.max(current - 1, 0));
    }, 1000);

    return () => window.clearTimeout(timerId);
  }, [resendCountdown]);

  function chooseRole(nextRole) {
    setRole(nextRole);
    if (nextRole !== "Vendor") setVendorType("");
    if (!isUnregistered) {
      setMessage("");
      setIsError(false);
    }
  }

  function handleOtpChange(index, value) {
    const digits = value.replace(/\D/g, "").slice(0, 6 - index).split("");
    setMessage("");
    setIsError(false);
    setIsUnregistered(false);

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
    setIsError(false);
    setIsUnregistered(false);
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

  const handleGetOTP = async () => {
    const normalizedMobile = mobile.trim();
    if (!/^[6-9]\d{9}$/.test(normalizedMobile)) {
      setIsError(true);
      setMessage("Please enter a valid 10-digit mobile number.");
      return;
    }

    setIsSendingOtp(true);
    setMessage("");
    setIsError(false);
    setIsUnregistered(false);
    try {
      const res = await authApi.sendOtp(normalizedMobile);
      if (!res?.success) {
        throw new Error(res?.message || "Failed to send OTP.");
      }
      setOtpDigits(Array(6).fill(""));
      setOtpSent(true);
      setResendCountdown(30);
      setMessage("OTP sent to your mobile number.");
      setIsError(false);
    } catch (err) {
      setIsError(true);
      setMessage(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to send OTP. Please try again."
      );
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    const normalizedMobile = mobile.trim();

    if (!/^[6-9]\d{9}$/.test(normalizedMobile)) {
      setIsError(true);
      setMessage("Please enter a valid 10-digit mobile number.");
      return;
    }

    if (!otpSent || !/^\d{6}$/.test(otp)) {
      setIsError(true);
      setMessage("Please enter a valid 6-digit OTP.");
      return;
    }

    setIsSubmitting(true);
    setMessage("");
    setIsError(false);
    setIsUnregistered(false);

    try {
      const res = await authApi.verifyOtp({
        mobile: normalizedMobile,
        otp,
        role,
        vendorType,
      });
      const authData = res?.data;

      if (!res?.success || !authData) {
        throw new Error(res?.message || "Unable to verify OTP.");
      }

      if (!authData.registered) {
        setCurrentUser(null);
        setIsUnregistered(true);
        setIsError(true);
        setMessage("This mobile number is not registered. Please register first.");
        return;
      }

      setCurrentUser(authData);

      if (!authData.profileComplete) {
        window.location.assign("/profile");
        return;
      }

      const destination = getDashboardDestination(authData, role, vendorType, returnTo);

      if (returnTo && destination === returnTo) {
        window.history.replaceState({}, "", destination);
        window.dispatchEvent(new PopStateEvent("popstate"));
      } else {
        window.location.assign(destination);
      }
    } catch (error) {
      setIsError(true);
      setMessage(
        error?.response?.data?.message ||
          error?.message ||
          "Invalid OTP or authentication failed. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-76px)] items-center justify-center bg-[#f7f9fb] px-4 py-8 max-[760px]:min-h-[calc(100vh-110px)]">
      {showRegisteredPopup && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-end px-4">
          <div
            aria-live="polite"
            className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border border-green-200 bg-white px-4 py-3 shadow-[0_12px_32px_rgba(27,45,65,0.18)]"
            role="status"
          >
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-green-700 text-xs font-bold text-white">
              ✓
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-gray-900">Account created successfully</p>
              <p className="mt-0.5 text-sm text-gray-600">
                Please log in with your mobile number and OTP.
              </p>
            </div>
            <button
              aria-label="Dismiss notification"
              className="shrink-0 rounded-lg px-1.5 text-lg leading-none text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
              onClick={() => setShowRegisteredPopup(false)}
              type="button"
            >
              ×
            </button>
          </div>
        </div>
      )}
      <div className="w-full max-w-[450px] rounded-2xl border border-[#e1e7ed] bg-white px-6 py-8 shadow-[0_8px_24px_rgba(27,45,65,0.08)] sm:px-10">
        <div className="mb-7 text-center">
          <img
            alt="Raithanna"
            className="mx-auto h-16 w-40 object-contain"
            src={logo}
          />
          <h1 className="mt-4 text-3xl font-bold text-gray-900">Login</h1>
          <p className="mt-2 text-sm text-gray-500">
            Enter your mobile number to continue.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <RoleChoiceCards
            selectedRole={role}
            onRoleChange={chooseRole}
            prompt="I am logging in as:"
          />

          <div>
            <label
              className="mb-1.5 block text-sm font-medium text-gray-700"
              htmlFor="login-mobile"
            >
              Mobile Number
            </label>
            <div className="flex gap-2">
              <input
                autoComplete="tel-national"
                className="min-w-0 flex-1 rounded-xl border border-gray-300 px-4 py-3 outline-none transition placeholder:text-gray-400 focus:border-green-600 focus:ring-2 focus:ring-green-100"
                id="login-mobile"
                maxLength={10}
                onChange={(e) => {
                  setMobile(e.target.value);
                  setOtpDigits(Array(6).fill(""));
                  setOtpSent(false);
                  setResendCountdown(0);
                  setIsUnregistered(false);
                  setMessage("");
                  setIsError(false);
                }}
                placeholder="10-digit mobile number"
                required
                type="tel"
                value={mobile}
              />
              <button
                className="shrink-0 whitespace-nowrap rounded-xl border border-green-700 px-4 py-3 font-semibold text-green-700 transition hover:bg-green-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={resendCountdown > 0 || isSendingOtp}
                onClick={handleGetOTP}
                type="button"
              >
                {isSendingOtp
                  ? "Sending..."
                  : otpSent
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
                className="mb-1.5 block text-sm font-medium text-gray-700"
                htmlFor="login-otp"
              >
                Enter OTP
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
                    id={index === 0 ? "login-otp" : undefined}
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

          {message && (
            <div
              className={`rounded-lg px-3 py-2 text-center text-sm ${
                isError ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"
              }`}
              role={isError ? "alert" : "status"}
            >
              <p>{message}</p>
              {isUnregistered && (
                <a
                  className="mt-2 inline-block font-semibold text-green-700 underline hover:text-green-800"
                  href={getAuthPath("/register", role, vendorType, returnTo)}
                >
                  Register Here
                </a>
              )}
            </div>
          )}

          <button
            className="w-full rounded-xl bg-green-700 py-3.5 font-semibold text-white shadow-md transition hover:bg-green-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? "Verifying..." : "Login"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-600">
          Don&apos;t have an account?{" "}
          <a
            className="font-semibold text-green-700 hover:underline"
            href={getAuthPath("/register", role, vendorType, returnTo)}
          >
            Register
          </a>
        </p>
        <div className="mt-3 text-center">
          <a
            className="text-sm text-gray-500 transition hover:text-green-700"
            href="/"
          >
            ← Back to Home
          </a>
        </div>
      </div>
    </div>
  );
}
