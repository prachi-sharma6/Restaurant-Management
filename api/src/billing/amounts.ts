export interface BillAmounts {
  subtotalPaise: number;
  discountPercent: number;
  discountPaise: number;
  gstPercent: number;
  cgstPaise: number;
  sgstPaise: number;
  /** What rounding to a whole rupee added or took away. */
  roundOffPaise: number;
  totalPaise: number;
}

/**
 * Works out a bill in whole paise. The discount comes off before tax, half of the GST goes to
 * the centre and half to the state, and the guest pays whole rupees.
 */
export function billAmounts(
  subtotalPaise: number,
  discountPercent: number,
  gstPercent: number,
): BillAmounts {
  const discountPaise = Math.round((subtotalPaise * discountPercent) / 100);
  const taxable = subtotalPaise - discountPaise;
  const half = Math.round((taxable * gstPercent) / 200);
  const exact = taxable + 2 * half;
  const totalPaise = Math.round(exact / 100) * 100;
  return {
    subtotalPaise,
    discountPercent,
    discountPaise,
    gstPercent,
    cgstPaise: half,
    sgstPaise: half,
    roundOffPaise: totalPaise - exact,
    totalPaise,
  };
}
