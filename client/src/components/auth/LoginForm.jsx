import { useState } from "react";
import Input from "../common/Input";
import Button from "../common/Button";
import PinInput from "./PinInput";
import { useLanguage } from "../../context/LanguageContext";

export default function LoginForm({
    onSubmit,
    loading = false,
    error = ""
}) {
    const { t } = useLanguage();
    const [phone, setPhone] = useState("");
    const [pin, setPin] = useState("");
    const [validationError, setValidationError] = useState("");

    const handleSubmit = (e) => {
        e.preventDefault();
        const cleanPhone = phone.trim();
        const cleanPin = pin.trim();

        if (!/^[0-9]{10}$/.test(cleanPhone)) {
            setValidationError(t("Please enter a valid 10-digit phone number."));
            return;
        }
        if (!/^[0-9]{4}$/.test(cleanPin)) {
            setValidationError(t("Please enter your 4-digit PIN."));
            return;
        }

        setValidationError("");
        onSubmit({
            phone: cleanPhone,
            pin: cleanPin,
        });
    };

    const displayedError = validationError || error;

    return (
        <form
            onSubmit={handleSubmit}
            className="space-y-6"
        >
            <Input
                label={t("Phone Number")}
                placeholder="9876543210"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) => {
                    setValidationError("");
                    setPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                }}
            />

            <div>
                <label className="text-sm font-medium opacity-80 mb-2 block">
                    {t("4 Digit PIN")}
                </label>
                <PinInput
                    value={pin}
                    onChange={(val) => {
                        setValidationError("");
                        setPin(val);
                    }}
                />
            </div>

            {displayedError && (
                <p className="text-red-500 text-sm">
                    {displayedError}
                </p>
            )}

            <Button
                type="submit"
                full
                loading={loading}
            >
                {t("Login")}
            </Button>
        </form>
    );
}