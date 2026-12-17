<?php

namespace Database\Factories;

use App\Enums\EmploymentStatus;
use App\Enums\EmploymentType;
use App\Enums\Gender;
use App\Models\Department;
use App\Models\Employee;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Employee>
 */
class EmployeeFactory extends Factory
{
    public function definition(): array
    {
        $gender = fake()->randomElement([Gender::Male, Gender::Female]);
        $first = fake()->firstName($gender->value);
        $last = fake()->lastName();
        $hireDate = fake()->dateTimeBetween('-8 years', '-1 month');

        return [
            'department_id' => Department::factory(),
            'first_name' => $first,
            'last_name' => $last,
            'email' => strtolower($first.'.'.$last.fake()->unique()->numberBetween(1, 99999)).'@meridian-demo.test',
            'phone' => fake()->numerify('+1 (###) ###-####'),
            'date_of_birth' => fake()->dateTimeBetween('-60 years', '-22 years')->format('Y-m-d'),
            'gender' => $gender,
            'address' => fake()->address(),
            'job_title' => fake()->jobTitle(),
            'employment_type' => EmploymentType::FullTime,
            'status' => EmploymentStatus::Active,
            'hire_date' => $hireDate->format('Y-m-d'),
            'salary' => fake()->numberBetween(38, 140) * 1000,
            'emergency_contact_name' => fake()->name(),
            'emergency_contact_phone' => fake()->numerify('+1 (###) ###-####'),
        ];
    }

    public function terminated(): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => EmploymentStatus::Terminated,
            'termination_date' => now()->subDays(fake()->numberBetween(1, 25))->format('Y-m-d'),
        ]);
    }

    public function status(EmploymentStatus $status): static
    {
        return $status === EmploymentStatus::Terminated
            ? $this->terminated()
            : $this->state(fn () => ['status' => $status]);
    }
}
