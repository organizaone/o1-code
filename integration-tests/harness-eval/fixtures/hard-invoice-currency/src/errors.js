// Copyright 2026 o1-code contributors
// SPDX-License-Identifier: GPL-3.0-only

// See docs/ERRORS.md for the codes.
export class InvoiceError extends Error {
  constructor(code, message, details = []) {
    super(message);
    this.name = 'InvoiceError';
    this.code = code;
    this.details = details;
  }
}
