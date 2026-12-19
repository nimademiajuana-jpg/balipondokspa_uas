"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { COUNTRY_NAMES } from "@/lib/countries";
import { apiFetch, errorMessage } from "@/lib/api-client";
import { t } from "@/lib/i18n";
import type { AuthUser } from "@/lib/types";

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{ user: AuthUser }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      toast.success(`Selamat datang, ${data.user.name.split(" ")[0]}.`);
      const target = next && next.startsWith("/") && !next.startsWith("//")
        ? next
        : data.user.role === "ADMIN"
          ? "/admin"
          : "/akun";
      router.replace(target);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {error ? (
        <div role="alert" className="rounded-md border border-danger/25 bg-danger-soft/60 px-3 py-2 text-sm text-danger">
          {error}
        </div>
      ) : null}
      <Field label="Email" htmlFor="email" required>
        <Input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          placeholder="nama@email.com"
          required
        />
      </Field>
      <Field label="Password" htmlFor="password" required>
        <div className="relative">
          <Input
            id="password"
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="••••••••"
            required
            className="pr-11"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded text-muted hover:bg-bg"
            aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={loading}>
        {loading ? "Memproses…" : "Masuk"}
        {!loading ? <ArrowRight className="h-4 w-4" /> : null}
      </Button>
      <p className="text-center text-[13px] text-muted">
        Belum punya akun?{" "}
        <Link href="/daftar" className="font-semibold text-brand hover:underline">
          Daftar sebagai pelanggan
        </Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [nationality, setNationality] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password minimal 8 karakter.");
      return;
    }
    if (password !== confirm) {
      setError("Konfirmasi password belum cocok.");
      return;
    }
    if (!nationality) {
      setError("Pilih kewarganegaraan terlebih dahulu.");
      return;
    }
    setLoading(true);
    try {
      await apiFetch<{ user: AuthUser }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, phone, nationality, password }),
      });
      toast.success("Akun berhasil dibuat.");
      router.replace("/akun");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {error ? (
        <div role="alert" className="rounded-md border border-danger/25 bg-danger-soft/60 px-3 py-2 text-sm text-danger">
          {error}
        </div>
      ) : null}
      <Field label="Nama lengkap" htmlFor="name" required>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
      </Field>
      <Field label="Email" htmlFor="email" required>
        <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
      </Field>
      <Field label="No. telepon / WhatsApp" htmlFor="phone" required>
        <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" required />
      </Field>
      <Field label="Kewarganegaraan" htmlFor="nationality" required hint="Dipakai untuk data laporan kunjungan tamu.">
        <Select id="nationality" value={nationality} onChange={(e) => setNationality(e.target.value)} required>
          <option value="">Pilih negara</option>
          {COUNTRY_NAMES.map((country) => (
            <option key={country} value={country}>{country}</option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Password" htmlFor="password" required hint="Minimal 8 karakter.">
          <div className="relative">
            <Input
              id="password"
              type={show ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute right-1 top-1 flex h-9 w-9 items-center justify-center rounded text-muted hover:bg-bg"
              aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>
        <Field label="Ulangi password" htmlFor="confirm" required>
          <Input
            id="confirm"
            type={show ? "text" : "password"}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            required
          />
        </Field>
      </div>
      <Button type="submit" size="lg" className="w-full" loading={loading}>
        {loading ? "Membuat akun…" : "Daftar akun"}
      </Button>
      <p className="flex items-start gap-2 text-[11px] leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
        Password disimpan dalam bentuk hash. Reservasi Anda dapat dilihat pada halaman akun setelah masuk.
      </p>
      <p className="text-center text-[13px] text-muted">
        Sudah punya akun?{" "}
        <Link href="/masuk" className="font-semibold text-brand hover:underline">
          Masuk
        </Link>
      </p>
    </form>
  );
}
