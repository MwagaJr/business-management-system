<?php

namespace Database\Seeders\Demo;

/**
 * Static reference data for the demo company "Northbridge Supplies Co.",
 * a B2B distributor of office and IT equipment that also sells
 * installation, support-contract and consulting services.
 *
 * All names are fictional.
 */
final class DemoCatalog
{
    public const COMPANY = [
        'company_name' => 'Northbridge Supplies Co.',
        'company_email' => 'hello@northbridge-supplies.test',
        'company_phone' => '+1 (555) 014-2290',
        'company_address' => '1450 Harbor Point Blvd, Suite 300, Portland, OR 97209, United States',
        'currency' => 'USD',
    ];

    /**
     * Departments with positions: [title, headcount, annual salary, employment type].
     *
     * @return array<string, array{name: string, description: string, positions: list<array{0: string, 1: int, 2: int, 3: string}>}>
     */
    public static function departments(): array
    {
        return [
            'EXEC' => [
                'name' => 'Executive Office',
                'description' => 'Company leadership, strategy and governance.',
                'positions' => [
                    ['Chief Executive Officer', 1, 195000, 'full_time'],
                    ['Chief Operating Officer', 1, 165000, 'full_time'],
                    ['Executive Assistant', 1, 58000, 'full_time'],
                ],
            ],
            'FIN' => [
                'name' => 'Finance & Accounting',
                'description' => 'Bookkeeping, payables, receivables, payroll and reporting.',
                'positions' => [
                    ['Finance Manager', 1, 105000, 'full_time'],
                    ['Senior Accountant', 1, 78000, 'full_time'],
                    ['Accountant', 2, 60000, 'full_time'],
                    ['Accounts Payable Clerk', 1, 46000, 'full_time'],
                ],
            ],
            'HR' => [
                'name' => 'Human Resources',
                'description' => 'Recruitment, onboarding, employee relations and benefits.',
                'positions' => [
                    ['HR Manager', 1, 92000, 'full_time'],
                    ['HR Generalist', 1, 60000, 'full_time'],
                    ['Talent Acquisition Specialist', 1, 56000, 'full_time'],
                ],
            ],
            'SALES' => [
                'name' => 'Sales & Marketing',
                'description' => 'Account management, new business and brand marketing.',
                'positions' => [
                    ['Sales Director', 1, 130000, 'full_time'],
                    ['Account Executive', 4, 68000, 'full_time'],
                    ['Sales Representative', 4, 50000, 'full_time'],
                    ['Marketing Specialist', 2, 60000, 'full_time'],
                    ['Marketing Intern', 1, 30000, 'intern'],
                ],
            ],
            'OPS' => [
                'name' => 'Operations & Warehouse',
                'description' => 'Purchasing, receiving, warehousing and fulfilment.',
                'positions' => [
                    ['Operations Manager', 1, 98000, 'full_time'],
                    ['Warehouse Supervisor', 1, 60000, 'full_time'],
                    ['Inventory Clerk', 2, 42000, 'full_time'],
                    ['Logistics Coordinator', 2, 50000, 'full_time'],
                    ['Warehouse Associate', 3, 36000, 'full_time'],
                    ['Warehouse Associate', 2, 20000, 'part_time'],
                ],
            ],
            'IT' => [
                'name' => 'IT Services',
                'description' => 'Client installations, managed support contracts and internal IT.',
                'positions' => [
                    ['IT Services Manager', 1, 120000, 'full_time'],
                    ['Systems Engineer', 2, 88000, 'full_time'],
                    ['Field Technician', 4, 58000, 'full_time'],
                    ['Network Consultant', 1, 82000, 'contract'],
                    ['IT Intern', 1, 28000, 'intern'],
                ],
            ],
            'SUP' => [
                'name' => 'Customer Support',
                'description' => 'Helpdesk, returns handling and customer success.',
                'positions' => [
                    ['Customer Support Lead', 1, 66000, 'full_time'],
                    ['Customer Support Specialist', 3, 45000, 'full_time'],
                    ['Customer Support Specialist', 1, 24000, 'part_time'],
                ],
            ],
        ];
    }

    /**
     * Demo login accounts: [email, name, role, employee job title to link (or null)].
     *
     * @return list<array{0: string, 1: string, 2: string, 3: ?string}>
     */
    public static function users(): array
    {
        return [
            ['superadmin@meridian.test', 'Morgan Ellis', 'Super Admin', 'IT Services Manager'],
            ['admin@meridian.test', 'Jordan Hale', 'Administrator', 'Chief Operating Officer'],
            ['finance@meridian.test', 'Priya Raman', 'Finance Manager', 'Finance Manager'],
            ['hr@meridian.test', 'Daniel Okafor', 'HR Manager', 'HR Manager'],
            ['sales@meridian.test', 'Elena Vasquez', 'Sales Manager', 'Sales Director'],
            ['inventory@meridian.test', 'Marcus Chen', 'Inventory Manager', 'Operations Manager'],
            ['viewer@meridian.test', 'Avery Lindqvist', 'Viewer', null],
        ];
    }

    public const DEMO_PASSWORD = 'Password123!';

    /**
     * Income/expense categories: [name, type, color, description].
     *
     * @return list<array{0: string, 1: string, 2: string, 3: string}>
     */
    public static function financialCategories(): array
    {
        return [
            ['Product Sales', 'income', '#2563EB', 'Revenue from hardware, furniture and supplies orders.'],
            ['Installation Services', 'income', '#0891B2', 'On-site installation and setup work.'],
            ['Support Contracts', 'income', '#7C3AED', 'Recurring managed IT support agreements.'],
            ['Consulting', 'income', '#059669', 'Network and workplace consulting engagements.'],
            ['Interest Income', 'income', '#65A30D', 'Interest earned on business bank accounts.'],
            ['Other Income', 'income', '#64748B', 'Miscellaneous income.'],

            ['Salaries & Wages', 'expense', '#DC2626', 'Monthly payroll for all departments.'],
            ['Inventory Purchases', 'expense', '#EA580C', 'Stock purchased from suppliers.'],
            ['Rent', 'expense', '#B45309', 'Office and warehouse lease.'],
            ['Utilities', 'expense', '#CA8A04', 'Electricity, water and internet.'],
            ['Software & Subscriptions', 'expense', '#9333EA', 'SaaS tools and licences.'],
            ['Marketing & Advertising', 'expense', '#DB2777', 'Online ads, events and promotional material.'],
            ['Travel & Entertainment', 'expense', '#0D9488', 'Client visits, travel and meals.'],
            ['Insurance', 'expense', '#4F46E5', 'Business liability and property insurance.'],
            ['Professional Fees', 'expense', '#0284C7', 'Legal, audit and advisory services.'],
            ['Equipment Maintenance', 'expense', '#78716C', 'Forklift, vehicle and equipment servicing.'],
            ['Shipping & Logistics', 'expense', '#F59E0B', 'Courier and freight costs for customer deliveries.'],
            ['Taxes & Licenses', 'expense', '#475569', 'Estimated tax payments and business licences.'],
            ['Bank Charges', 'expense', '#94A3B8', 'Account fees and card processing charges.'],
            ['Refunds & Returns', 'expense', '#F43F5E', 'Customer refunds for returned goods.'],
        ];
    }

    /**
     * Product categories with their supplier, SKU prefix, B2B order quantity range and products.
     * Product: [name, unit cost, selling price, unit, reorder level].
     *
     * @return array<string, array{prefix: string, supplier: string, qty: array{0: int, 1: int}, products: list<array{0: string, 1: float, 2: float, 3: string, 4: int}>}>
     */
    public static function products(): array
    {
        return [
            'Computers & Laptops' => [
                'prefix' => 'CMP', 'supplier' => 'Vertex Computing Distribution', 'qty' => [1, 8],
                'products' => [
                    ['ProBook 14 Business Laptop', 720, 1049, 'pcs', 12],
                    ['ProBook 16 Performance Laptop', 980, 1399, 'pcs', 8],
                    ['UltraSlim 13 Notebook', 640, 899, 'pcs', 10],
                    ['Compact Desktop Tower i5', 520, 749, 'pcs', 8],
                    ['Workstation Tower i7', 1150, 1599, 'pcs', 5],
                    ['Mini PC Office Edition', 310, 449, 'pcs', 10],
                    ['Chromebook Education 11', 190, 279, 'pcs', 15],
                    ['2-in-1 Convertible Tablet PC', 560, 799, 'pcs', 6],
                ],
            ],
            'Monitors & Displays' => [
                'prefix' => 'MON', 'supplier' => 'ClearView Display Supply', 'qty' => [2, 12],
                'products' => [
                    ['24" Full HD IPS Monitor', 105, 159, 'pcs', 20],
                    ['27" QHD Office Monitor', 185, 269, 'pcs', 15],
                    ['32" 4K Professional Monitor', 340, 489, 'pcs', 6],
                    ['34" Ultrawide Curved Monitor', 390, 559, 'pcs', 5],
                    ['Portable 15.6" USB-C Monitor', 120, 179, 'pcs', 8],
                    ['Dual Monitor Desk Arm', 38, 69, 'pcs', 15],
                ],
            ],
            'Networking' => [
                'prefix' => 'NET', 'supplier' => 'NetCore Wholesale', 'qty' => [1, 10],
                'products' => [
                    ['8-Port Gigabit Switch', 22, 39, 'pcs', 20],
                    ['24-Port Managed Switch', 210, 319, 'pcs', 5],
                    ['Wi-Fi 6 Access Point', 95, 149, 'pcs', 15],
                    ['Business VPN Router', 160, 249, 'pcs', 6],
                    ['Cat6 Ethernet Cable 3m (10-pack)', 18, 32, 'pack', 30],
                    ['Network Rack Cabinet 12U', 240, 369, 'pcs', 3],
                    ['Mesh Wi-Fi System (3-pack)', 180, 279, 'set', 6],
                ],
            ],
            'Printers & Scanners' => [
                'prefix' => 'PRN', 'supplier' => 'PrintSource Partners', 'qty' => [1, 6],
                'products' => [
                    ['Mono Laser Printer', 140, 219, 'pcs', 8],
                    ['Color Laser Multifunction Printer', 360, 529, 'pcs', 5],
                    ['Wide-Format Inkjet Printer', 520, 769, 'pcs', 3],
                    ['Document Scanner with ADF', 230, 349, 'pcs', 4],
                    ['Thermal Label Printer', 65, 109, 'pcs', 8],
                    ['Black Toner Cartridge (High Yield)', 48, 89, 'pcs', 30],
                    ['Color Toner Cartridge Set', 145, 239, 'set', 12],
                ],
            ],
            'Office Furniture' => [
                'prefix' => 'FUR', 'supplier' => 'Summit Office Interiors', 'qty' => [1, 6],
                'products' => [
                    ['Ergonomic Mesh Office Chair', 125, 229, 'pcs', 12],
                    ['Executive Leather Chair', 210, 379, 'pcs', 4],
                    ['Height-Adjustable Standing Desk', 290, 499, 'pcs', 6],
                    ['L-Shaped Corner Desk', 230, 389, 'pcs', 4],
                    ['4-Drawer Filing Cabinet', 140, 239, 'pcs', 5],
                    ['Conference Table, 8-Seat', 520, 899, 'pcs', 2],
                    ['Mobile Pedestal, 3-Drawer', 85, 149, 'pcs', 8],
                    ['Bookcase, 5-Shelf', 75, 139, 'pcs', 5],
                ],
            ],
            'Office Supplies' => [
                'prefix' => 'SUP', 'supplier' => 'Keystone Office Supply', 'qty' => [5, 40],
                'products' => [
                    ['Copy Paper A4 (5-ream box)', 22, 36, 'box', 60],
                    ['Ballpoint Pens (box of 50)', 9, 17, 'box', 40],
                    ['Sticky Notes Assorted (24-pack)', 11, 21, 'pack', 30],
                    ['Heavy-Duty Stapler', 14, 27, 'pcs', 15],
                    ['Whiteboard Markers (12-pack)', 8, 16, 'pack', 30],
                    ['Spiral Notebooks (10-pack)', 12, 22, 'pack', 25],
                    ['Desk Organizer Set', 16, 32, 'set', 15],
                    ['Laminating Pouches (100-pack)', 13, 25, 'pack', 15],
                ],
            ],
            'Storage & Memory' => [
                'prefix' => 'STO', 'supplier' => 'DataVault Components', 'qty' => [2, 15],
                'products' => [
                    ['1TB NVMe SSD', 58, 99, 'pcs', 20],
                    ['2TB External Portable Drive', 62, 109, 'pcs', 15],
                    ['32GB USB Flash Drive (10-pack)', 45, 79, 'pack', 10],
                    ['16GB DDR4 RAM Module', 34, 59, 'pcs', 20],
                    ['4-Bay NAS Enclosure', 310, 479, 'pcs', 3],
                    ['8TB NAS Hard Drive', 145, 229, 'pcs', 10],
                ],
            ],
            'Accessories' => [
                'prefix' => 'ACC', 'supplier' => 'Peripheral Plus Trading', 'qty' => [3, 25],
                'products' => [
                    ['Wireless Keyboard & Mouse Combo', 24, 45, 'set', 30],
                    ['Ergonomic Vertical Mouse', 18, 35, 'pcs', 20],
                    ['Noise-Cancelling Headset', 58, 99, 'pcs', 15],
                    ['HD Webcam 1080p', 32, 59, 'pcs', 20],
                    ['USB-C Docking Station', 95, 169, 'pcs', 12],
                    ['Laptop Backpack', 22, 45, 'pcs', 15],
                    ['Surge Protector, 8-Outlet', 16, 32, 'pcs', 20],
                    ['Wireless Presenter', 14, 29, 'pcs', 10],
                ],
            ],
        ];
    }

    /** Suffixes used to build believable fictional business customer names. */
    public const BUSINESS_SUFFIXES = [
        'Dental Group', 'Law Partners', 'Logistics', 'Architects', 'Medical Clinic', 'Accounting LLP',
        'Realty', 'Engineering', 'Consulting Group', 'Academy', 'Design Studio', 'Manufacturing Co.',
        'Insurance Agency', 'Veterinary Hospital', 'Property Management', 'Construction', 'Marketing Agency',
        'Financial Advisors', 'Charter School', 'Hotel & Suites', 'Pharmacy', 'Fitness Center', 'Foods Inc.',
        'Software Labs',
    ];

    /** @var array<string, list<array{0: string, 1: string, 2: string}>> country => [city, region, postal] */
    public const INTERNATIONAL_CITIES = [
        'CA' => [['Vancouver', 'BC', 'V6B 1A1'], ['Toronto', 'ON', 'M5H 2N2'], ['Calgary', 'AB', 'T2P 1J9']],
        'GB' => [['London', 'Greater London', 'EC1A 1BB'], ['Manchester', 'Greater Manchester', 'M1 1AE']],
    ];

    /** Recurring overhead payees. */
    public const PAYEES = [
        'Rent' => 'Harborview Properties LLC',
        'Utilities' => 'Metro Power & Water',
        'Insurance' => 'Cascade Mutual Insurance',
        'Professional Fees' => ['Whitfield & Moore LLP', 'Pinecrest Audit Partners', 'Larkspur Advisory'],
        'Software & Subscriptions' => ['CloudSuite Inc.', 'LedgerPro Software', 'TeamDesk Online', 'SecureMail Hosting'],
        'Marketing & Advertising' => ['BrightPath Digital Ads', 'Northwest Trade Expo', 'Inkwell Print Studio', 'SocialReach Media'],
        'Travel & Entertainment' => ['SkyHigh Airlines', 'Riverside Hotel Group', 'Cityline Car Rental', 'The Copper Kettle Bistro'],
        'Equipment Maintenance' => ['LiftRight Forklift Services', 'FleetCare Auto', 'Precision HVAC'],
        'Shipping & Logistics' => 'SwiftRoute Freight',
        'Taxes & Licenses' => 'State Department of Revenue',
        'Bank Charges' => 'First Cascade Bank',
    ];
}
