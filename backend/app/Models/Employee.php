<?php

namespace App\Models;

use App\Enums\EmploymentStatus;
use App\Enums\EmploymentType;
use App\Enums\Gender;
use App\Models\Concerns\HasReferenceNumber;
use App\Models\Concerns\LogsBusinessActivity;
use Database\Factories\EmployeeFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Employee extends Model
{
    /** @use HasFactory<EmployeeFactory> */
    use HasFactory, HasReferenceNumber, LogsBusinessActivity, SoftDeletes;

    protected $fillable = [
        'user_id',
        'department_id',
        'first_name',
        'last_name',
        'email',
        'phone',
        'date_of_birth',
        'gender',
        'address',
        'job_title',
        'employment_type',
        'status',
        'hire_date',
        'termination_date',
        'salary',
        'emergency_contact_name',
        'emergency_contact_phone',
        'notes',
    ];

    protected $attributes = [
        'status' => 'active',
    ];

    protected function casts(): array
    {
        return [
            'date_of_birth' => 'date',
            'hire_date' => 'date',
            'termination_date' => 'date',
            'salary' => 'decimal:2',
            'status' => EmploymentStatus::class,
            'employment_type' => EmploymentType::class,
            'gender' => Gender::class,
        ];
    }

    public function referenceColumn(): string
    {
        return 'employee_number';
    }

    public function referenceSequence(): string
    {
        return 'employee_number_seq';
    }

    public function formatReference(int $next): string
    {
        return sprintf('EMP-%05d', $next);
    }

    protected function email(): Attribute
    {
        return Attribute::set(fn (string $value) => mb_strtolower(trim($value)));
    }

    protected function fullName(): Attribute
    {
        return Attribute::get(fn () => "{$this->first_name} {$this->last_name}");
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Departments this employee manages. */
    public function managedDepartments(): HasMany
    {
        return $this->hasMany(Department::class, 'manager_id');
    }

    /** Employees still on the payroll (any status except terminated). */
    public function scopeEmployed(Builder $query): void
    {
        $query->where('status', '!=', EmploymentStatus::Terminated->value);
    }

    /** Case-insensitive search across name, email and employee number. */
    public function scopeSearch(Builder $query, string $term): void
    {
        $like = '%'.addcslashes(trim($term), '%_\\').'%';

        $query->where(function (Builder $q) use ($like) {
            $q->whereRaw("(first_name || ' ' || last_name) ILIKE ?", [$like])
                ->orWhere('email', 'ILIKE', $like)
                ->orWhere('employee_number', 'ILIKE', $like);
        });
    }

    protected function activitySubjectLabel(): string
    {
        return "{$this->first_name} {$this->last_name}";
    }
}
