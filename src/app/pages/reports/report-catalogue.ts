/** Static report navigation catalogue. Entries outside Sales/Purchase are
 * navigation-only until a matching authorized query is connected. */
export interface ReportCatalogueGroup {
  id: string;
  label: string;
  reports: string[];
}

export const REPORT_CATALOGUE_GROUPS: ReportCatalogueGroup[] = [
  {
    id: 'inventory', label: 'Inventory & Stock Reports', reports: [
      'Current Stock', 'Stock Ledger', 'Stock Valuation', 'Stock Movement', 'Low Stock', 'Out-of-Stock',
      'Negative Stock', 'Opening Stock', 'Stock Adjustment', 'Stock Transfer', 'Physical Stock Count',
      'Stock Variance', 'Slow-Moving Stock', 'Non-Moving / Dead Stock', 'Fast-Moving Stock',
      'Warehouse-wise Stock', 'Branch-wise Stock', 'Reserved Stock', 'Reorder Report', 'Damaged Stock',
      'Stock Reconciliation',
    ],
  },
  {
    id: 'payments', label: 'Payments & Cash Reports', reports: [
      'Payment Overview', 'Payment Register', 'Receipt Register', 'Payment Mode-wise Summary',
      'Cash Collection', 'UPI Collection', 'Card Collection', 'Bank Collection', 'Cashier-wise Collection',
      'Daily Cash Summary', 'Cash Book', 'Bank Book', 'Cash Short / Excess', 'Advance Payments',
      'Unallocated Payments', 'Payment Allocation', 'Refund Register', 'Day Closing Report',
    ],
  },
  {
    id: 'customers', label: 'Customer Reports', reports: [
      'Customer List', 'Customer-wise Sales', 'Customer Transaction History', 'Customer Outstanding',
      'Due / Overdue Analysis', 'Customer Ageing', 'Customer Payment History', 'Customer Returns',
      'Top Customers', 'New Customers', 'Inactive Customers', 'Customer Credit Limit Utilization',
    ],
  },
  {
    id: 'suppliers', label: 'Supplier Reports', reports: [
      'Supplier List', 'Supplier-wise Purchase', 'Supplier Transaction History', 'Supplier Outstanding',
      'Supplier Ageing', 'Supplier Payment History', 'Supplier Returns', 'Supplier Rate Comparison',
      'Top Suppliers', 'Pending Supplier Payments',
    ],
  },
  {
    id: 'gst', label: 'Tax & GST Reports', reports: [
      'GST Sales Summary', 'GST Purchase Summary', 'Tax Rate-wise Summary', 'HSN / SAC Summary',
      'Taxable Value & Tax Breakdown', 'CGST / SGST / IGST Summary', 'CESS Summary',
      'Sales Return Tax Summary', 'Purchase Return Tax Summary', 'Credit Note / Debit Note Register',
      'Input Tax Credit Summary', 'GST Reconciliation',
    ],
  },
  {
    id: 'profit', label: 'Profit & Business Analysis', reports: [
      'Gross Sales vs Net Sales', 'Gross Profit', 'Product-wise Margin', 'Category-wise Margin',
      'Brand-wise Margin', 'Discount Impact', 'Returns Impact', 'Revenue Trend', 'Expense Summary',
      'Business Performance', 'Branch Performance', 'Sales vs Purchase', 'Target vs Actual',
    ],
  },
  {
    id: 'operations', label: 'Orders & Operations', reports: [
      'Sales Order Register', 'Pending Sales Orders', 'Purchase Order Register', 'Pending Purchase Orders',
      'Goods Received Register', 'Delivery / Dispatch Status', 'Pending Deliveries', 'Backorder Report',
      'Order Fulfilment', 'Branch Transfer Register',
    ],
  },
  {
    id: 'products', label: 'Product & Pricing Reports', reports: [
      'Product Master List', 'Product-wise Sales & Purchase', 'Product Price List', 'MRP vs Selling Price',
      'Purchase Rate History', 'Selling Price History', 'Product Margin', 'Barcode-wise Transactions',
      'Unit-wise Transactions', 'Product Variants / Models', 'Free Quantity Report',
      'Product Inactive / Discontinued',
    ],
  },
  {
    id: 'audit', label: 'Audit, Users & Security', reports: [
      'User Activity Log', 'Transaction Audit Trail', 'Created / Modified Transactions',
      'Cancelled / Voided Transactions', 'Approval History', 'User-wise Sales',
      'Permission Change History', 'Login Activity', 'Day Closing Audit',
    ],
  },
  {
    id: 'grocery', label: 'Grocery & Supermarket', reports: [
      'Loose Goods / Weighing Sales', 'Unit-wise Sales (kg, g, litre, piece)', 'Expiry / Near-Expiry',
      'Batch-wise Stock', 'Offer / Combo Performance', 'Perishable Stock Loss',
    ],
  },
  {
    id: 'pharmacy', label: 'Pharmacy & Medical', reports: [
      'Batch-wise Stock', 'Expiry / Near-Expiry', 'Drug-wise Sales', 'Manufacturer-wise Sales',
      'Schedule / Controlled Medicine Register', 'Expiry Return / Supplier Claims',
    ],
  },
  {
    id: 'electronics', label: 'Mobile, Electronics & Appliances', reports: [
      'IMEI / Serial Number Register', 'Model-wise Sales', 'Warranty Status', 'Warranty Claims',
      'Accessories Sales', 'Device-wise Stock',
    ],
  },
  {
    id: 'garments', label: 'Garments & Footwear', reports: [
      'Size-wise Stock', 'Color-wise Stock', 'Variant-wise Sales', 'Style / Season-wise Sales',
      'Size Availability', 'Collection Performance',
    ],
  },
  {
    id: 'restaurant', label: 'Restaurant, Bakery & Cafe', reports: [
      'Table / Order Sales', 'Item-wise Sales', 'Kitchen Order Status', 'Recipe / Ingredient Consumption',
      'Food Wastage', 'Delivery Platform Sales',
    ],
  },
  {
    id: 'wholesale', label: 'Wholesale & Distribution', reports: [
      'Distributor-wise Sales', 'Territory-wise Sales', 'Scheme / Free Quantity', 'Credit Limit & Overdue',
      'Salesman Route Performance', 'Order Fulfilment',
    ],
  },
  {
    id: 'service', label: 'Service & Repair Businesses', reports: [
      'Service Job Register', 'Job Status / Pending Jobs', 'Technician-wise Performance',
      'Spare Parts Consumption', 'Service Revenue', 'Warranty / AMC Report',
    ],
  },
  {
    id: 'manufacturing', label: 'Manufacturing', reports: [
      'Production Register', 'Material Consumption', 'BOM-wise Cost', 'Finished Goods Stock',
      'Production Variance', 'Wastage / Scrap',
    ],
  },
];
