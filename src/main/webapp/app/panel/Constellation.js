/**
 * Constellation produces a specialized network graph of high frequency terms that are connected by similar word vectors.
 *
 * @example
 * 
 * let config = {
 * 	"analysis": "ca",
 * 	"dimensions": 2,
 * 	"limit": 50
 * }; 
 * 
 * loadCorpus("austen").tool("constellation", config);
 * @class Constellation
 * @tutorial constellation
 * @memberof Tools
 */
Ext.define('Voyant.panel.Constellation', {
	extend: 'Ext.panel.Panel',
	mixins: ['Voyant.panel.Panel'],
	alias: 'widget.constellation',
	statics: {
		i18n: {
			tokenEmbedding: "Token Embeddings",
			chunkEmbedding: "Chunk Embeddings",
			customTextInput: "Insert node text here.",
			addCustomNode: "Add Custom Node",
			title: 'Constellation',
			options: 'Options',
			selectedTerms: 'Selected Terms',
			hideUnselected: 'Hide Unselected Terms',
			cutoff: 'Similarity Threshold',
			numTerms: 'Terms',
			analysis: 'Analysis',
			chunkSize: 'Chunk Size',
			chunkOverlap: 'Chunk Overlap',
			ca: 'Correspondence Analysis',
			pca: 'Principal Component Analysis',
			tsne: 't-SNE',
			distance: 'Distance Metric',
			cosine: 'Cosine Similarity',
			euclidean: 'Euclidean',
			maxStrength: 'Connections',
			// maxConnections: 'Max Connections',
			linkStrength: 'Link Strength',
			bodyStrength: 'Body Strength',
			help: 'Constellation produces a specialized network graph of high frequency terms that are connected by similar word vectors.',
			helpTip: 'Constellation produces a specialized network graph of high frequency terms that are connected by similar word vectors.',
			loadingModel: 'Loading model',
			errorLoadingModel: 'Error loading model',
			creatingEmbeddings: 'Creating vector embeddings',
			creatingEdges: "Calculating Edges"
		},
		api: {
			/**
			 * @memberof Tools.Constellation
			 * @instance
			 * @property {String} analysis The type of analysis to perform. Options are: 'ca', 'pca', 'tsne', 'tokenEmbedding' and 'chunkEmbedding'.
			 */
			analysis: 'ca',

			/**
			 * @memberof Tools.Constellation
			 * @instance
			 * @property {docId}
			 */
			docId: undefined,

			/**
			 * @memberof Tools.Constellation
			 * @instance
			 * @property {limit}
			 * @default
			 */
			limit: 150,

			/**
			 * @memberof Tools.Constellation
			 * @instance
			 * @property {Number} dimensions The number of dimensions to render, either 2 or 3. Only used in 'ca', 'pca', and 'tsne'.
			 * @default
			 */
			dimensions: 3,

			/**
			 * @memberof Tools.Constellation
			 * @instance
			 * @property {stopList} Stoplist to use for analysis, not used in chunkEmbedding
			 * @default
			 */
			stopList: 'auto',

			/**
			 * @memberof Tools.Constellation
			 * @instance
			 * @property {chunkSize} Approximate number of tokens to include in each chunk during chunkEmbedding.
			 * @default
			 */
			chunkSize: 10,

			/**
			 * @memberof Tools.Constellation
			 * @instance
			 * @property {chunkOverlap} Approximate number of tokens to overlap in each chunk during chunkEmbedding.
			 * @default
			 */
			chunkOverlap: 10,

			/**
			 * @memberof Tools.Constellation
			 * @instance
			 * @property {embeddingModel} Huggingface Embedding model to use for both token and chunk embedding views.
			 * @default
			 */
			embeddingModel: "Xenova/all-MiniLM-L6-v2"
			// embeddingModel: "Xenova/gte-small"
		},
		glyph: 'xf1e0@FontAwesome'
	},
	
	config: {
		caStore: undefined,
		pcaStore: undefined,
		tsneStore: undefined,
		corpusTermsStore: undefined,
		tokensStore: undefined,

		jsLoaded: false,
		corpusLoaded: false,

		chartData: undefined,

		modelPipeline: undefined,

		metric: 'cosine',
		maxStrength: 1000,
		// maxConnections: 50,
		linkStrength: 1500,
		bodyStrength: 1500,

		options: [{xtype: 'stoplistoption'}]
	},
	
	constructor: function(config) {
		this.callParent(arguments);
		this.mixins['Voyant.panel.Panel'].constructor.apply(this, arguments);
	},
	
	initComponent: function() {
		this.setCaStore(Ext.create('Voyant.data.store.CAAnalysis', {
			parentPanel: this,
			listeners: { load: this.handleAnalysis, scope: this }
		}));
		this.setPcaStore(Ext.create('Voyant.data.store.PCAAnalysis', {
			parentPanel: this,
			listeners: { load: this.handleAnalysis, scope: this }
		}));
		this.setTsneStore(Ext.create('Voyant.data.store.TSNEAnalysis', {
			parentPanel: this,
			listeners: { load: this.handleAnalysis, scope: this }
		}));
		this.setCorpusTermsStore(Ext.create('Voyant.data.store.CorpusTerms', {
			parentPanel: this,
			listeners: { load: this.handleTerms, scope: this }
		}));
		this.setTokensStore(Ext.create('Voyant.data.store.Tokens', {
			parentPanel: this,
			listeners: { load: this.handleTokens, scope: this }
		}));

		Ext.apply(this, {
			title: this.localize('title'),
			layout: 'border',
			items: [{
				xtype: 'container',
				region: 'center',
				layout: 'fit',
				style: 'backgroundColor: #fff',
				items: {
					xtype: 'component',
					itemId: 'visParent',
					listeners: {
						resize: function(cmp, width, height) {
							var svg = cmp.getEl().down('svg');
							if (svg) {
								d3.select(svg.dom).attr('width', width).attr('height', height);
								// Ext.Function.defer(this.zoomToFit, 50, this);
							}
						},
						scope: this
					}
				}
			},{
				title: this.localize('options'),
				xtype: 'panel',
				width: 200,
				minWidth: 150,
				region: 'west',
				split: true,
				collapsible: true,
				scrollable: 'y',
				layout: {
					type: 'vbox',
					align: 'stretch'
				},
				defaults: {
					xtype: 'button',
					margin: '5',
					labelAlign: 'top'
				},
				items: [{
					xtype: 'documentselectorbutton'
				},{
					text: this.localize('analysis'),
					itemId: 'analysis',
					glyph: 'xf1ec@FontAwesome',
					menu: {
						items: [
							{text: this.localize('ca'), itemId: 'analysis_ca', group:'analysis', xtype: 'menucheckitem'},
							{text: this.localize('pca'), itemId: 'analysis_pca', group:'analysis', xtype: 'menucheckitem'},
							{text: this.localize('tsne'), itemId: 'analysis_tsne', group:'analysis', xtype: 'menucheckitem'},
							{text: this.localize('tokenEmbedding'), itemId: 'analysis_tokenEmbedding', group:'analysis', xtype: 'menucheckitem'},
							{text: this.localize('chunkEmbedding'), itemId: 'analysis_chunkEmbedding', group:'analysis', xtype: 'menucheckitem'}
						],
						listeners: {
							render: function(field) {
								field.child('#analysis_'+this.getApiParam('analysis')).setChecked(true);
							},
							click: function(menu, item) {
								if (item !== undefined) {
									var analysis = item.getItemId().split('_')[1];
									if (analysis !== this.getApiParam('analysis')) {
										this.doAnalysisChange(analysis);
										this.setApiParam('analysis', analysis);
										this.loadFromApis();
									}
								}
							},
							scope: this
						}
					}
				},{
					xtype: 'slider',
					fieldLabel: this.localize('numTerms'),
					minValue: 10,
					maxValue: 1000,
					increment: 5,
					listeners: {
						render: function(field) {
							field.setValue(this.getApiParam('limit'));
						},
						changecomplete: function(field, newVal) {
							this.setApiParam('limit', newVal);
							this.loadFromApis();
						},
						scope: this
					}
				},{
					xtype: 'slider',
					fieldLabel: this.localize('chunkSize'),
					minValue: 1,
					maxValue: 50,
					increment: 1,
					itemId: 'chunkSize',
					listeners: {
						render: function(field) {
							field.setValue(this.getApiParam('chunkSize'));
						},
						changecomplete: function(field, newVal) {
							this.setApiParam('chunkSize', newVal);
							this.loadFromApis();
						},
						scope: this
					}
				},{
					xtype: 'slider',
					fieldLabel: this.localize('chunkOverlap'),
					minValue: 0,
					maxValue: 40,
					increment: 1,
					itemId: 'chunkOverlap',
					listeners: {
						render: function(field) {
							field.setValue(this.getApiParam('chunkOverlap'));
						},
						changecomplete: function(field, newVal) {
							this.setApiParam('chunkOverlap', newVal);
							this.loadFromApis();
						},
						scope: this
					}
				},{
					xtype: 'textarea',
					itemId: 'customTextInput',
					emptyText: this.localize('customTextInput'),
					height: 70,
				},{
					xtype: 'button',
					itemId: 'addCustomNode',
					text: this.localize('addCustomNode'),
					handler: function() {
						this.addCustomNode(this.down("#customTextInput").getValue());
					},
					scope: this,
				},{
					xtype: 'container',
					html: '<hr style="border: none; border-top: 1px solid #cfcfcf;"/>'
				},{
					xtype: 'slider',
					fieldLabel: this.localize('maxStrength'),
					value: this.getMaxStrength(),
					minValue: 0,
					maxValue: 2000,
					increment: 1,
					listeners: {
						change: function(field, newVal) {
							this.setMaxStrength(newVal);
							this.updateGraph();
						},
						scope: this
					}
				},{
					xtype: 'slider',
					fieldLabel: this.localize('linkStrength'),
					value: this.getLinkStrength(),
					minValue: 1,
					maxValue: 3000,
					increment: 1,
					listeners: {
						change: function(field, newVal) {
							this.setLinkStrength(newVal);
							let chartData = this.getChartData();
							if (!chartData) return;
							chartData.simulation.force("link").distance(x => x.sim * newVal);
							chartData.simulation.alpha(1).restart();
						},
						scope: this
					}
				},{
					xtype: 'slider',
					fieldLabel: this.localize('bodyStrength'),
					value: this.getBodyStrength(),
					minValue: 1,
					maxValue: 3000,
					increment: 1,
					listeners: {
						change: function(field, newVal) {
							this.setBodyStrength(newVal);
							let chartData = this.getChartData();
							if (!chartData) return;
							chartData.simulation.force("body").strength(-newVal);
							chartData.simulation.alpha(1).restart();
						},
						scope: this
					}
				},{
					xtype: 'container',
					html: '<hr style="border: none; border-top: 1px solid #cfcfcf;"/>'
				},{
					xtype: 'checkbox',
					itemId: 'hideUnselected',
					boxLabel: this.localize('hideUnselected'),
					listeners: {
						change: function(field, val) {
							let chartData = this.getChartData();
							if (!chartData) return;
							chartData.hide_unselected = val;
							Voyant.panel.Constellation.constellation.update_graph(chartData);
						},
						scope: this
					}
				},{
					xtype: 'multiselector',
					title: this.localize('selectedTerms'),
					itemId: 'selectedTerms',
					fieldName: 'label',
					fieldTitle: 'Term',
					disableSelection: true,
					search: {
						xtype: 'multiselector-search',
						width: 200,
						height: 200,
						store: Ext.create('Ext.data.JsonStore', {
							fields: ['id', 'label'],
							data: []
						})
					},
					store: Ext.create('Ext.data.JsonStore', {
						fields: ['id', 'label'],
						data: [],
						listeners: {
							add: function(store, records) {
								console.log("adding value")
								var record = records[0];
								var node = this.parseSelection(record.get('label'));
								let chartData = this.getChartData();
								if (!chartData) return;
								chartData.selection.add(node.id);
								Voyant.panel.Constellation.constellation.update_graph(chartData, false);
							},
							remove: function(store, records) {
								var record = records[0];
								let chartData = this.getChartData();
								if (!chartData) return;
								chartData.selection.delete(record.get('id'));
								Voyant.panel.Constellation.constellation.update_graph(chartData, false);
							},
							scope: this
						}
					})
				}]
			}]
		});

		this.on('boxready', function(src, corpus) {
			console.log('boxready')
			d3.select('head').insert('script')
				.attr('type', 'module')
				.attr('onload', function() {
					this.setJsLoaded(true);
					if (this.getCorpusLoaded()) {
						console.log('br load')
						this.loadFromApis();
					}
				}.bind(this))
				.attr('src', Voyant.application.getBaseUrl()+'resources/constellation/main.js');
			d3.select('head').insert('link')
				.attr('rel', 'stylesheet')
				.attr('type', 'text/css')
				.attr('href', Voyant.application.getBaseUrl()+'resources/constellation/style.css');
		}, this);
		
		this.on('loadedCorpus', function(src, corpus) {
			if (this.isVisible()) {
				console.log('loadedCorpus')
				this.getCaStore().setCorpus(corpus);
				this.getPcaStore().setCorpus(corpus);
				this.getTsneStore().setCorpus(corpus);
				this.getCorpusTermsStore().setCorpus(corpus);
				this.getTokensStore().setCorpus(corpus);

				this.doAnalysisChange(this.getApiParam('analysis'));

				this.setCorpusLoaded(true);
				if (this.getJsLoaded()) {
					console.log('lc load')
					this.loadFromApis();
				}
			}
		}, this);

		this.on('corpusSelected', function(src, corpus) {
			this.setApiParam('docId', undefined);
			this.loadFromApis();
		}, this);
		this.on('documentsSelected', function(src, docIds) {
			this.setApiParam('docId', docIds);
			this.loadFromApis();
		}, this);
		
		this.on('activate', function() { // load after tab activate (if we're in a tab panel)
			if (this.getCorpus()) {
				// only preloadEntities if there isn't already data
				// if (this.down('voyantnetworkgraph').getNodeData().length === 0) {
				// 	Ext.Function.defer(this.preloadEntities, 100, this);
				// }
			}
		}, this);
		
		this.on('query', function(src, query) {this.loadFromQuery(query);}, this);
		
		this.on('constellationJSLoaded', function() {
			console.log('constellationJSLoaded');
			if (this.getJsLoaded() && this.getCorpusLoaded()) {
				this.loadFromApis();
			}
		})

		this.callParent(arguments);
	},

	addCustomNode: function(text) {
		text = (text || '').trim()
		let chartData = this.getChartData();
		let modelConfig = this.getModelPipeline();
		if (!text || !chartData || !modelConfig) {
			return
		}

		let me = this;

		let node = {
			"label": text.substring(0, 20),
			"id": text.substring(0, 20),
			"text": text,
		}

		let button = this.down('#addCustomNode');
		button.setDisabled(true);
		Voyant.panel.Constellation.hg.populate_embed_data(modelConfig, [node]).then(vectors => {
			// Add vector to word
			node = vectors[0]
			Voyant.panel.Constellation.constellation.insert_node(node, chartData)

			me.down('#selectedTerms').getStore().add(node)
			chartData.simulation.alpha(0.5).restart();
			me.down('#customTextInput').setValue('')

			button.setDisabled(false)
		})
	},

	doAnalysisChange: function(analysis) {

		console.log(analysis)

		this.setApiParam('analysis', analysis);
		const isChunkEmbedding = (analysis === 'chunkEmbedding')
		this.queryById('chunkSize').setVisible(isChunkEmbedding);
		this.queryById('chunkOverlap').setVisible(isChunkEmbedding);

		const isEmbedding = (analysis === 'chunkEmbedding' || analysis === 'tokenEmbedding')
		this.queryById("addCustomNode").setVisible(isEmbedding);
		this.queryById("customTextInput").setVisible(isEmbedding);
	},

	initGraph: function(nodes, edges) {
		var el = this.down('#visParent').getEl();
		el.update('');
		var width = el.getWidth();
		var height = el.getHeight();
		
		var graphId = 'constellationGraph';
		var svg = d3.select(el.dom).append('svg').attr('width', width).attr('height', height).attr('id', graphId);
		let simulation;

		[svg, simulation] = Voyant.panel.Constellation.constellation.init_graph(width, height, graphId);

		simulation.force("link").distance(x => x.sim * this.getLinkStrength());
		simulation.force("body").strength(-this.getBodyStrength());

		svg.select("#nodes").on('click', function(event) {
			let data = event.target.__data__;
    	if (!data) return;

			let store = this.down('#selectedTerms').getStore();
			let idx = store.findExact('id', data.id)
			if (idx !== -1) {
				store.removeAt(idx);
			} else {
				store.add({id: data.id, label: data.label});
			}
		}.bind(this));

		var selection = new Set();
		this.down('#selectedTerms').getStore().each(function(r) {
			selection.add(r.get('id'));
		})

		this.setChartData({
			svg: svg,
			simulation: simulation,
			metric: Voyant.panel.Constellation.vec.cosine_similarity,
			cutoff: this.getMaxStrength(),
			// connections: this.getMaxConnections(),
			hidden: false,//document.getElementById("hidetext").checked,
			hide_unselected: this.down('#hideUnselected').getValue(),
			selection: selection,
			nodes: nodes,
			edges: edges
		});
	},

	updateGraph: function() {
		var chartData = this.getChartData();
		if (!chartData) return;

		chartData.cutoff = this.getMaxStrength();

		Voyant.panel.Constellation.constellation.update_graph(chartData);
	},

	handleNodeClick: function(event, data) {
		event.stopImmediatePropagation();
		event.preventDefault();
		this.dispatchEvent('termsClicked', this, [data.id]);
	},

	loadFromApis: function() {
		if (Voyant.panel.Constellation.vec === undefined) return;

		var params = {};
		Ext.apply(params, this.getApiParams());
		delete params.analysis;
		if (this.getApiParam('analysis') === 'tsne') {
			this.getTsneStore().load({
				params: params
			});
		} else if (this.getApiParam('analysis') === 'pca') {
			this.getPcaStore().load({
				params: params
			});
		} else if (this.getApiParam("analysis") === "tokenEmbedding") {
			this.getCorpusTermsStore().load({
				params: params
			})
		} else if (this.getApiParam("analysis") === "chunkEmbedding") {
			let chunk_params = this.getChunkParams();
			let test = {...params, limit: chunk_params.limit, stopList: false, stripTags: "BLOCKSONLY"}

			this.getTokensStore().load({
				params: test
			})
		} else {
			console.log(this.getApiParam("analysis"))
			this.getCaStore().load({
				params: params
			});
		}
	},

	getChunkParams: function() {
		const given_limit = this.getApiParam("limit");
		const chunkSize = this.getApiParam("chunkSize");
		const chunkOverlap = this.getApiParam("chunkOverlap");

		return {
			limit: given_limit * (chunkSize - Math.round(chunkSize * chunkOverlap / 100)),
			// Voyant tokenizer includes separators as a token.
		  // Doubling the requested tokens makes each chunk align closer to what the
		  // user expects a token should be.
		  size: chunkSize * 2,
			overlap: Math.round(chunkOverlap * chunkSize / 100),
			given_limit: given_limit
		}
	},

	generateVectorEmbeddings: function(model_input) {
		let model_data = this.getModelPipeline();
		if (model_data === undefined) {
			model_data = {
				name: this.getApiParam("embeddingModel"), // TODO: Add model selector.
				type: "feature-extraction",
				args: {},
				runtime_args: {pooling: "mean", normalize: true},
			}
		}

		var visParent = this.down('#visParent');
		visParent.setLoading(this.localize('loadingModel'));
		Voyant.panel.Constellation.hg.load_embed_model(model_data)
			.then((output_data) => {
				this.setModelPipeline(output_data);

				visParent.setLoading(this.localize('creatingEmbeddings'));
				setTimeout(function() {
					Voyant.panel.Constellation.hg.populate_embed_data(output_data, model_input).then(nodes => {
						console.log(nodes.length);
						visParent.setLoading(false);
						this.handleData(nodes);
					})
				}.bind(this), 10);
			})
			.catch((err) => {
				this.showError(this.localize('errorLoadingModel'));
				visParent.setLoading(false);
			});
	},

	handleTerms: function(store, records) {
		let tokens = records.map(x => x.getData())
		let model_input = [];
		tokens.forEach(token => model_input.push({
			"label": token.term,
			"text": token.term,
		}))

		this.generateVectorEmbeddings(model_input)
	},

	chunkTokens: function(tokens) {
		const chunk_params = this.getChunkParams()

		const chunks = [];
		const step = chunk_params.size - chunk_params.overlap;

		for (let start = 0; start < tokens.length; start += step) {
			chunks.push(tokens.slice(start, start + chunk_params.size).join(""));
			if (chunks.length >= chunk_params.given_limit) {
				// The tokens tool uses "limit" as an approximate for some reason. It frequently returns
				// more tokens than we ask for. So we are just going to stop processing once our maximum
				// is reached.
				break;
			}
		}

		console.log("chunks", chunk_params.limit, chunk_params.given_limit, chunks.length)

		return chunks;
	},

	handleTokens: function(store, records) {
		let tokens = records.map(x => x.getData().term)

		console.log("server returned", tokens.length, "tokens")

		const chunks = this.chunkTokens(tokens)

		let model_input = [];
		chunks.forEach(token => model_input.push({
			"label": token.substring(0, 20),
			"text": token,
		}))

		this.generateVectorEmbeddings(model_input)
	},



	handleAnalysis: function(store) {
		var rec = store.getAt(0);
		var tokens = rec.getTokens();
		var data = tokens.map(function(token) { return token.getData(); });
		if (this.getApiParam('analysis') === 'ca') {
			data = data.filter(function(d) { return d.category === 'term'; });
		}

		let nodes = data.map(x => {
			return {
				id: x["term"],
				label: x["term"],
				vector: x["vector"]
			}
		});

		this.handleData(nodes);
	},

	handleData: function(nodes) {


		var selectedTermsToRemove = [];
		var selectedTermsStore = this.down('#selectedTerms').getStore();
		selectedTermsStore.each(function(record) {
			var id = record.get('id');
			if (nodes.find(n => n.id === id) === undefined) {
				selectedTermsToRemove.push(record);
			}
		});
		selectedTermsToRemove.forEach(function(r) {
			selectedTermsStore.remove(r);
		})
		
		this.down('#selectedTerms').getSearch().store.loadRawData(nodes);

		let visParent = this.down('#visParent')
		visParent.setLoading(this.localize('creatingEdges'));
		setTimeout(function() {
			let edges = Voyant.panel.Constellation.constellation.generate_edges(nodes, Voyant.panel.Constellation.vec.cosine_similarity);
			visParent.setLoading(false);

			this.initGraph(nodes, edges);
			this.updateGraph();
		}.bind(this), 10);
	},

	parseSelection(selection) {
		var chartData = this.getChartData();
		var vec = Voyant.panel.Constellation.vec;

		// Return early if the node already exists.
		let current = vec.get_from_array(selection, chartData.nodes);
		if (current !== false) {
			return current
		}

		let values = selection.split(" ");

		let temp = null;
		let next = vec.add;

		for (let x of values) {
			let row = vec.get_from_array(x, chartData.nodes).vector

			if (x === "+") {
			next = vec.add
			} else if (x === "-") {
			next = vec.subtract
			} else if (row !== undefined) {
			temp = next(temp, row)
			} else {
			console.log("unknown word", x)
			}
		}

		// Return early if selection is invalid.
		if (temp === null) {
			return false
		}

		return Voyant.panel.Constellation.constellation.insert_node(selection, selection, temp, chartData)
	}
});
