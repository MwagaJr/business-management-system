<?php

namespace Database\Seeders\Demo;

use App\Enums\EmploymentStatus;
use App\Enums\EmploymentType;
use App\Enums\Gender;
use App\Models\Department;
use App\Models\Employee;
use App\Models\User;
use App\Services\SettingsService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

class DemoOrganizationSeeder extends Seeder
{
    private const EMAIL_DOMAIN = 'northbridge-supplies.test';

    /** @var array<string, true> */
    private array $usedEmails = [];

    public function run(SettingsService $settings): void
    {
        $settings->update(DemoCatalog::COMPANY + ['allow_registration' => true]);

        $users = $this->createDemoUsers();
        $linkByTitle = collect(DemoCatalog::users())
            ->filter(fn (array $u) => $u[3] !== null)
            ->mapWithKeys(fn (array $u) => [$u[3] => $users[$u[0]]]);

        foreach (DemoCatalog::departments() as $code => $definition) {
            $department = Department::create([
                'code' => $code,
                'name' => $definition['name'],
                'description' => $definition['description'],
            ]);

            $manager = null;

            foreach ($definition['positions'] as $index => [$title, $headcount, $salary, $type]) {
                for ($i = 0; $i < $headcount; $i++) {
                    $isLead = $index === 0 && $i === 0;
                    $linkedUser = $linkByTitle->pull($title);

                    $employee = $this->createEmployee($department, $title, $salary, EmploymentType::from($type), $isLead, $linkedUser);
                    $manager ??= $employee;
                }
            }

            $department->update(['manager_id' => $manager->id]);
        }

        $this->createTerminatedEmployees();
        $this->assignSpecialStatuses();
    }

    /** @return array<string, User> keyed by email */
    private function createDemoUsers(): array
    {
        $users = [];

        foreach (DemoCatalog::users() as [$email, $name, $role]) {
            $user = User::create([
                'name' => $name,
                'email' => $email,
                'password' => DemoCatalog::DEMO_PASSWORD,
            ]);
            $user->forceFill([
                'email_verified_at' => now()->subYear(),
                'is_active' => true,
                'last_login_at' => now()->subHours(fake()->numberBetween(1, 96)),
                'last_login_ip' => '10.0.'.fake()->numberBetween(1, 20).'.'.fake()->numberBetween(2, 250),
            ])->save();
            $user->assignRole($role);

            $users[$email] = $user;
        }

        // A deactivated account, to demonstrate access revocation in the admin screens.
        $former = User::create(['name' => 'Taylor Brooks', 'email' => 'former.employee@meridian.test', 'password' => DemoCatalog::DEMO_PASSWORD]);
        $former->forceFill(['is_active' => false, 'email_verified_at' => now()->subYears(2)])->save();
        $former->assignRole('Sales Manager');

        return $users;
    }

    private function createEmployee(
        Department $department,
        string $title,
        int $baseSalary,
        EmploymentType $type,
        bool $isLead,
        ?User $user = null,
    ): Employee {
        if ($user) {
            [$first, $last] = explode(' ', $user->name, 2);
            $gender = Gender::Undisclosed;
        } else {
            $gender = fake()->randomElement([Gender::Male, Gender::Female]);
            $first = fake()->firstName($gender->value);
            $last = fake()->lastName();
        }

        $hireDate = match (true) {
            $isLead => Carbon::instance(fake()->dateTimeBetween('-9 years', '-3 years')),
            $type === EmploymentType::Intern => Carbon::instance(fake()->dateTimeBetween('-7 months', '-2 months')),
            default => Carbon::instance(fake()->dateTimeBetween('-6 years', '-4 months')),
        };

        // ±6% variation around the position's base salary, rounded to the nearest 500.
        $salary = (int) (round($baseSalary * fake()->randomFloat(3, 0.94, 1.06) / 500) * 500);

        return Employee::create([
            'user_id' => $user?->id,
            'department_id' => $department->id,
            'first_name' => $first,
            'last_name' => $last,
            'email' => $this->uniqueEmail($first, $last),
            'phone' => fake()->numerify('+1 (503) ###-####'),
            'date_of_birth' => $hireDate->copy()->subYears(fake()->numberBetween($isLead ? 32 : 20, 50))->subDays(fake()->numberBetween(0, 364))->toDateString(),
            'gender' => $gender,
            'address' => fake()->streetAddress().', Portland, OR '.fake()->numerify('972##'),
            'job_title' => $title,
            'employment_type' => $type,
            'status' => EmploymentStatus::Active,
            'hire_date' => $hireDate->toDateString(),
            'salary' => $salary,
            'emergency_contact_name' => fake()->name(),
            'emergency_contact_phone' => fake()->numerify('+1 (503) ###-####'),
        ]);
    }

    /** Former staff: they appear in history/payroll before their termination date. */
    private function createTerminatedEmployees(): void
    {
        $leavers = [
            ['SALES', 'Sales Representative', 50000, 8],
            ['OPS', 'Warehouse Associate', 36000, 5],
            ['IT', 'Field Technician', 58000, 3],
            ['SUP', 'Customer Support Specialist', 45000, 10],
        ];

        foreach ($leavers as [$code, $title, $salary, $monthsAgo]) {
            $department = Department::where('code', $code)->firstOrFail();
            $employee = $this->createEmployee($department, $title, $salary, EmploymentType::FullTime, false);

            $terminatedOn = now()->subMonths($monthsAgo)->endOfMonth();

            $employee->update([
                'status' => EmploymentStatus::Terminated,
                'hire_date' => $terminatedOn->copy()->subMonths(fake()->numberBetween(14, 48))->toDateString(),
                'termination_date' => $terminatedOn->toDateString(),
                'notes' => fake()->randomElement(['Resigned: relocated out of state.', 'Resigned: accepted another offer.', 'Contract ended by mutual agreement.']),
            ]);
        }
    }

    /** A realistic mix of non-active statuses among non-managers. */
    private function assignSpecialStatuses(): void
    {
        $candidates = Employee::query()
            ->whereNull('user_id')
            ->where('status', EmploymentStatus::Active)
            ->whereNotIn('id', Department::query()->whereNotNull('manager_id')->select('manager_id'))
            ->where('employment_type', '!=', EmploymentType::Intern)
            ->orderBy('id')
            ->get();

        // Seeded Faker (not ORDER BY random()) so the selection is reproducible.
        $candidates = collect(fake()->randomElements($candidates->all(), 6));

        $statuses = [EmploymentStatus::OnLeave, EmploymentStatus::OnLeave, EmploymentStatus::Suspended];

        foreach ($statuses as $i => $status) {
            $candidates[$i]->update(['status' => $status]);
        }

        // Recent hires still on probation.
        foreach ($candidates->slice(3) as $employee) {
            $employee->update([
                'status' => EmploymentStatus::Probation,
                'hire_date' => now()->subDays(fake()->numberBetween(20, 80))->toDateString(),
            ]);
        }
    }

    private function uniqueEmail(string $first, string $last): string
    {
        $base = Str::lower(Str::ascii($first).'.'.preg_replace('/[^A-Za-z]/', '', Str::ascii($last)));
        $email = "{$base}@".self::EMAIL_DOMAIN;
        $n = 2;

        while (isset($this->usedEmails[$email])) {
            $email = "{$base}{$n}@".self::EMAIL_DOMAIN;
            $n++;
        }

        $this->usedEmails[$email] = true;

        return $email;
    }
}
