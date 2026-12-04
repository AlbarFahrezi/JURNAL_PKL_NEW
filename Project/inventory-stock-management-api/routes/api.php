<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\SupplierController;
use App\Http\Controllers\Api\WarehouseController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\StockController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\TransactionController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\UserController;

// =====================================================
// AUTHENTICATION & PASSWORD RESET REQUEST
// =====================================================

Route::post('/login', [AuthController::class, 'login']);
Route::post('/password-reset-requests', [UserController::class, 'requestReset']);

// =====================================================
// PROTECTED ROUTES (ADMINISTRATOR & OPERATOR)
// =====================================================

Route::middleware('auth:sanctum')->group(function () {

    // -------------------------------------------------
    // PROFILE, PASSWORD & LOGOUT
    // -------------------------------------------------
    Route::get('/profile', [AuthController::class, 'profile']);
    Route::post('/profile', [AuthController::class, 'updateProfile']);
    Route::post('/profile/password', [UserController::class, 'changePassword']);
    Route::delete('/profile/avatar', [AuthController::class, 'deleteAvatar']);
    Route::post('/logout', [AuthController::class, 'logout']);

    // -------------------------------------------------
    // DASHBOARD
    // -------------------------------------------------
    Route::get('/dashboard', [DashboardController::class, 'index']);

    // -------------------------------------------------
    // KATALOG PRODUK & KATEGORI (READ-ONLY UNTUK OPERATOR)
    // -------------------------------------------------
    Route::get('/products', [ProductController::class, 'index']);
    Route::get('/products/{product}', [ProductController::class, 'show']);
    Route::get('/categories', [CategoryController::class, 'index']);
    Route::get('/categories/{category}', [CategoryController::class, 'show']);

    // -------------------------------------------------
    // STOCK HISTORY
    // -------------------------------------------------
    Route::get('/stock-history', [StockController::class, 'history']);

    // =================================================
    // TRANSACTIONS (OPERASIONAL DRAFT)
    // =================================================
    Route::get('/transactions', [TransactionController::class, 'index']);
    Route::post('/transactions', [TransactionController::class, 'store']);
    Route::get('/transactions/{transaction}', [TransactionController::class, 'show']);
    Route::put('/transactions/{transaction}', [TransactionController::class, 'update']);
    Route::delete('/transactions/{transaction}', [TransactionController::class, 'destroy']);
    Route::post('/transactions/{transaction}/cancel', [TransactionController::class, 'cancel']);

    // =================================================
    // REPORTS
    // =================================================
    Route::get('/reports/daily', [ReportController::class, 'daily']);
    Route::get('/reports/period', [ReportController::class, 'period']);
    Route::get('/reports/statistics', [ReportController::class, 'statistics']);
    Route::get('/reports/export/pdf', [ReportController::class, 'exportPdf']);
    Route::get('/reports/export/excel', [ReportController::class, 'exportExcel']);

    // =================================================
    // ADMIN ONLY
    // =================================================
    Route::middleware('admin')->group(function () {

        // Master Data (Create, Update, Delete)
        Route::apiResource('categories', CategoryController::class)->except(['index', 'show']);
        Route::apiResource('suppliers', SupplierController::class);
        Route::apiResource('warehouses', WarehouseController::class);
        Route::apiResource('products', ProductController::class)->except(['index', 'show']);

        // Approval Penyelesaian Transaksi (Maker-Checker)
        Route::post('/transactions/{transaction}/complete', [TransactionController::class, 'complete']);

        // Manual Stock Management
        Route::post('/stock-in', [StockController::class, 'stockIn']);
        Route::post('/stock-out', [StockController::class, 'stockOut']);
        Route::post('/stock-adjustment', [StockController::class, 'stockAdjustment']);

        // User Management, Password Reset Approval & Audit Log Foto
        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::get('/users/reset-logs', [UserController::class, 'resetLogs']);
        Route::post('/users/{user}/reset-password', [UserController::class, 'resetPassword'])
            ->middleware('throttle:5,10');
        Route::post('/users/{user}/dismiss-reset', [UserController::class, 'dismissReset']);
    });
});