<?php

namespace App\Http\Responses;

/**
 * After a correct username & password the admin lands in the ERP (/erp), not in the
 * website backend. The backend opens only from the ERP's "Kelola Website" button.
 */
class ErpLoginResponse implements \App\Erp\FilamentLoginResponse
{
    public function toResponse($request)
    {
        $request->session()->forget('erp.dari_erp');

        return redirect()->route('erp.index');
    }
}
