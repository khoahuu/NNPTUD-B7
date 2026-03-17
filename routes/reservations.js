var express = require('express');
var router = express.Router();
let mongoose = require('mongoose');
let { checkLogin } = require('../utils/authHandler.js');
let reservationModel = require('../schemas/reservations');
let cartModel = require('../schemas/cart');
let productModel = require('../schemas/products');
let inventoryModel = require('../schemas/inventories');

// GET all reservations của user
router.get('/', checkLogin, async function (req, res, next) {
    let reservations = await reservationModel.find({ user: req.userId }).populate('items.product');
    res.send(reservations);
});

// GET 1 reservation của user
router.get('/:id', checkLogin, async function (req, res, next) {
    try {
        let reservation = await reservationModel.findOne({ _id: req.params.id, user: req.userId }).populate('items.product');
        if (!reservation) return res.status(404).send({ message: 'Không tìm thấy reservation' });
        res.send(reservation);
    } catch (err) {
        res.status(400).send({ message: 'ID không hợp lệ' });
    }
});

// POST reserveACart - đặt hàng từ cart
router.post('/reserveACart', checkLogin, async function (req, res, next) {
    try {
        let userId = req.userId;
        let cart = await cartModel.findOne({ user: userId });
        if (!cart || cart.items.length === 0)
            return res.status(400).send({ message: 'Giỏ hàng trống' });

        let items = [];
        let totalAmount = 0;

        for (let item of cart.items) {
            let product = await productModel.findById(item.product);
            if (!product)
                return res.status(404).send({ message: `Sản phẩm ${item.product} không tồn tại` });

            let inventory = await inventoryModel.findOne({ product: item.product });
            if (!inventory || (inventory.stock - inventory.reserved) < item.quantity)
                return res.status(400).send({ message: `Sản phẩm ${product.title} không đủ hàng` });

            inventory.reserved += item.quantity;
            await inventory.save();

            let subtotal = product.price * item.quantity;
            totalAmount += subtotal;
            items.push({ product: item.product, quantity: item.quantity, price: product.price, subtotal });
        }

        let reservation = new reservationModel({
            user: userId,
            items,
            totalAmount,
            ExpiredAt: new Date(Date.now() + 15 * 60 * 1000)
        });
        await reservation.save();
        res.send(reservation);
    } catch (err) {
        next(err);
    }
});

// POST reserveItems - đặt hàng từ list sản phẩm
router.post('/reserveItems', checkLogin, async function (req, res, next) {
    try {
        let userId = req.userId;
        let { items: inputItems } = req.body;
        if (!inputItems || inputItems.length === 0)
            return res.status(400).send({ message: 'Danh sách sản phẩm trống' });

        let items = [];
        let totalAmount = 0;

        for (let item of inputItems) {
            let product = await productModel.findById(item.product);
            if (!product)
                return res.status(404).send({ message: `Sản phẩm ${item.product} không tồn tại` });

            let inventory = await inventoryModel.findOne({ product: item.product });
            if (!inventory || (inventory.stock - inventory.reserved) < item.quantity)
                return res.status(400).send({ message: `Sản phẩm ${product.title} không đủ hàng` });

            inventory.reserved += item.quantity;
            await inventory.save();

            let subtotal = product.price * item.quantity;
            totalAmount += subtotal;
            items.push({ product: item.product, quantity: item.quantity, price: product.price, subtotal });
        }

        let reservation = new reservationModel({
            user: userId,
            items,
            totalAmount,
            ExpiredAt: new Date(Date.now() + 15 * 60 * 1000)
        });
        await reservation.save();
        res.send(reservation);
    } catch (err) {
        next(err);
    }
});

// POST cancelReserve/:id - huỷ reservation
router.post('/cancelReserve/:id', checkLogin, async function (req, res, next) {
    try {
        let reservation = await reservationModel.findOne({ _id: req.params.id, user: req.userId });
        if (!reservation)
            return res.status(404).send({ message: 'Không tìm thấy reservation' });
        if (reservation.status !== 'actived')
            return res.status(400).send({ message: 'Reservation không thể huỷ' });

        for (let item of reservation.items) {
            await inventoryModel.findOneAndUpdate(
                { product: item.product },
                { $inc: { reserved: -item.quantity } }
            );
        }

        reservation.status = 'cancelled';
        await reservation.save();
        res.send(reservation);
    } catch (err) {
        next(err);
    }
});

module.exports = router;
