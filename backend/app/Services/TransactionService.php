<?php

namespace App\Services;

use App\Models\Transaction;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class TransactionService
{
    /** recorded_by always comes from the authenticated user, never from input. */
    public function create(array $data, User $recordedBy): Transaction
    {
        return DB::transaction(function () use ($data, $recordedBy) {
            $transaction = new Transaction($data);
            $transaction->recorded_by = $recordedBy->id;
            $transaction->save();

            return $transaction;
        });
    }

    public function update(Transaction $transaction, array $data): Transaction
    {
        $transaction->update($data);

        return $transaction;
    }

    /** FIN-08: soft delete; deleted transactions are excluded from every total. */
    public function delete(Transaction $transaction): void
    {
        $transaction->delete();
    }
}
