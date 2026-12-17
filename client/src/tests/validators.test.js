/**
 * Phase 3 — auth and customer validator unit tests.
 * Guards the form validation logic used on Login, Register, and Customer pages.
 */
import { describe, it, expect } from 'vitest';
import {
  validateEmail,
  validatePhone,
  validatePassword,
  normalizeIndianPhone,
  validateLoginForm,
  validateRegisterForm,
  validateCustomerForm,
} from '../utils/validators';

describe('validateEmail', () => {
  it('accepts standard email addresses', () => {
    expect(validateEmail('user@example.com')).toBe(true);
    expect(validateEmail('a@b.co.in')).toBe(true);
  });
  it('rejects missing @ or domain', () => {
    expect(validateEmail('notanemail')).toBe(false);
    expect(validateEmail('@nodomain')).toBe(false);
    expect(validateEmail('no-at-sign')).toBe(false);
  });
  it('is case-insensitive via normalisation', () => {
    expect(validateEmail('USER@EXAMPLE.COM')).toBe(true);
  });
});

describe('validatePhone', () => {
  it('accepts valid Indian 10-digit mobiles starting 6-9', () => {
    expect(validatePhone('9876543210')).toBe(true);
    expect(validatePhone('6000000001')).toBe(true);
  });
  it('rejects numbers starting with 1-5', () => {
    expect(validatePhone('5000000000')).toBe(false);
  });
  it('rejects numbers shorter or longer than 10 digits', () => {
    expect(validatePhone('987654321')).toBe(false);  // 9 digits
    expect(validatePhone('98765432109')).toBe(false); // 11 digits
  });
  it('strips +91 prefix before validating', () => {
    expect(validatePhone('+919876543210')).toBe(true);
  });
});

describe('normalizeIndianPhone', () => {
  it('removes +91 prefix', () => {
    expect(normalizeIndianPhone('+919876543210')).toBe('9876543210');
  });
  it('passes through 10-digit numbers unchanged', () => {
    expect(normalizeIndianPhone('9876543210')).toBe('9876543210');
  });
  it('returns empty string for null/undefined', () => {
    expect(normalizeIndianPhone(null)).toBe('');
    expect(normalizeIndianPhone(undefined)).toBe('');
  });
});

describe('validatePassword', () => {
  it('accepts passwords >= 6 characters', () => {
    expect(validatePassword('abcdef')).toBe(true);
    expect(validatePassword('a very long password 123')).toBe(true);
  });
  it('rejects passwords < 6 characters', () => {
    expect(validatePassword('abc')).toBe(false);
    expect(validatePassword('')).toBe(false);
  });
});

describe('validateLoginForm', () => {
  it('returns no errors for valid credentials', () => {
    expect(validateLoginForm({ email: 'a@b.com', password: 'pass123' })).toEqual({});
  });
  it('requires email', () => {
    const e = validateLoginForm({ email: '', password: 'pass123' });
    expect(e.email).toBeTruthy();
  });
  it('requires valid email format', () => {
    const e = validateLoginForm({ email: 'notvalid', password: 'pass123' });
    expect(e.email).toBeTruthy();
  });
  it('requires password', () => {
    const e = validateLoginForm({ email: 'a@b.com', password: '' });
    expect(e.password).toBeTruthy();
  });
});

describe('validateRegisterForm', () => {
  const valid = { name: 'Ramesh', email: 'r@b.com', phone: '9876543210', password: 'pass123', confirmPassword: 'pass123' };
  it('returns no errors for a complete valid form', () => {
    expect(validateRegisterForm(valid)).toEqual({});
  });
  it('flags mismatched passwords', () => {
    const e = validateRegisterForm({ ...valid, confirmPassword: 'different' });
    expect(e.confirmPassword).toBeTruthy();
  });
  it('flags invalid phone', () => {
    const e = validateRegisterForm({ ...valid, phone: '1234567890' });
    expect(e.phone).toBeTruthy();
  });
});

describe('validateCustomerForm', () => {
  it('requires customer name', () => {
    const e = validateCustomerForm({ name: '', phone: '', email: '', address: '', notes: '' });
    expect(e.name).toBeTruthy();
  });
  it('accepts empty optional fields', () => {
    const e = validateCustomerForm({ name: 'Suresh', phone: '', email: '', address: '', notes: '' });
    expect(Object.keys(e)).toHaveLength(0);
  });
  it('flags invalid phone when provided', () => {
    const e = validateCustomerForm({ name: 'Suresh', phone: '12345', email: '', address: '', notes: '' });
    expect(e.phone).toBeTruthy();
  });
  it('flags invalid email when provided', () => {
    const e = validateCustomerForm({ name: 'Suresh', phone: '', email: 'bademail', address: '', notes: '' });
    expect(e.email).toBeTruthy();
  });
});
