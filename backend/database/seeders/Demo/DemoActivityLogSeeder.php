<?php

namespace Database\Seeders\Demo;

use App\Models\Customer;
use App\Models\Employee;
use App\Models\Product;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * A believable recent audit trail (last ~2 weeks) so the Activity Log screen
 * is populated on first run. Historic demo rows are created with logging
 * disabled; from now on, real user actions are logged automatically.
 */
class DemoActivityLogSeeder extends Seeder
{
    public function run(): void
    {
        $users = User::all()->keyBy('email');

        Transaction::query()->with('recorder')->latest('created_at')->limit(30)->get()
            ->each(fn (Transaction $t) => activity('transaction')
                ->causedBy($t->recorder)
                ->performedOn($t)
                ->event('created')
                ->withProperties(['attributes' => [
                    'reference' => $t->reference,
                    'type' => $t->type->value,
                    'amount' => (string) $t->amount,
                    'transaction_date' => $t->transaction_date->toDateString(),
                    'description' => $t->description,
                ]])
                ->createdAt($t->created_at)
                ->log('created'));

        Customer::query()->where('status', 'lead')->latest('created_at')->limit(6)->get()
            ->each(fn (Customer $c) => activity('customer')
                ->causedBy($users['sales@meridian.test'])
                ->performedOn($c)
                ->event('created')
                ->withProperties(['attributes' => ['name' => $c->name, 'company_name' => $c->company_name, 'status' => 'lead']])
                ->createdAt($c->created_at)
                ->log('created'));

        Employee::query()->where('status', 'probation')->get()
            ->each(fn (Employee $e) => activity('employee')
                ->causedBy($users['hr@meridian.test'])
                ->performedOn($e)
                ->event('created')
                ->withProperties(['attributes' => ['first_name' => $e->first_name, 'last_name' => $e->last_name, 'job_title' => $e->job_title, 'status' => 'probation']])
                ->createdAt($e->hire_date->copy()->subDays(3)->setTime(10, 15))
                ->log('created'));

        Product::query()->orderBy('id')->limit(4)->get()
            ->each(function (Product $p, int $i) use ($users) {
                $old = bcmul((string) $p->selling_price, '0.95', 2);
                activity('product')
                    ->causedBy($users['inventory@meridian.test'])
                    ->performedOn($p)
                    ->event('updated')
                    ->withProperties(['old' => ['selling_price' => $old], 'attributes' => ['selling_price' => (string) $p->selling_price]])
                    ->createdAt(now()->subDays(10 - $i)->setTime(11, 5))
                    ->log('updated');
            });

        foreach ($users as $user) {
            if ($user->last_login_at) {
                activity('auth')
                    ->causedBy($user)
                    ->event('login')
                    ->withProperties(['ip' => $user->last_login_ip])
                    ->createdAt($user->last_login_at)
                    ->log('Logged in');
            }
        }
    }
}
